/**
 * dsh-proxy-pro — host half (Cordis plugin).
 *
 * Routes the runtime through an upstream or the local rules relay when enabled:
 *  - model requests and plain fetch(): the undici global dispatcher
 *  - web_search / web_fetch: the dsh-http-proxy POLICY that dsh-web-fetch-http's
 *    proxyRouteFor() reads (the KEY fix the stock dsh-plugin-proxy lacks — see
 *    docs/LESSONS.md §2-§3)
 *  - spawned tools: HTTP_PROXY / HTTPS_PROXY / ALL_PROXY / NO_PROXY are
 *    written into process.env
 *
 * Everything goes through ONE channel: `installProxyFromEnvironment(envLike)`.
 * That call owns the environment, the global dispatcher, and the module-level
 * policy state as one coherent unit, so the plugin never touches undici
 * directly and no dispatcher/instance skew is possible (LESSONS §3: mixed
 * undici instances → UND_ERR_INVALID_ARG).
 *
 * A "never applied yet" guard keeps boot with `enabled: false` a strict no-op
 * on the transport, so dsh-proxy-pro can coexist with dsh-plugin-proxy during
 * migration (NFR-4: only the row whose switch is ON owns the dispatcher).
 *
 * Configuration lives in the `proxy` settings namespace (Settings → 代理管理),
 * layered over the composition entry (cordis.patch.yml).
 *
 * @module dsh-proxy-pro
 */
import z from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { installProxyFromEnvironment, proxyRouteFor } from '@deepseek-ai/dsh-http-proxy'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { startRuleRelay } from './rule-relay.js'
import {
  classifyProbeStatus,
  classifyTargetFailure,
  combineDualProbe,
  configPayload,
  headNeedsGetRetry,
  keepaliveHint,
  makeSystemProxyReader,
  normalizeProxyUrl,
  parseProxyRules,
  proxySource,
  readProxyConfig,
  redactProxyUrl,
  resolveEntryId,
  resolveProxyState,
  ruleRoute,
  summarize,
  systemFactsEqual,
} from './proxy-core.js'
import {
  PROXY_CONFIG_PARAMETERS,
  PROXY_SET_PARAMETERS,
  PROXY_STATUS_SCHEMA,
  PROXY_TEST_PARAMETERS,
  PROXY_TEST_SCHEMA,
} from './tool-schemas.js'

const execFileAsync = promisify(execFile)

/** Cordis plugin name (also the bundle row id in cordis.patch.yml). */
const name = 'dsh-proxy-pro'

/** Services this plugin must resolve before it applies. */
const inject = ['tools', 'systemPrompt', 'settings']

/** Settings namespace owning the proxy configuration (shared with stock
 *  tooling). Plain literal: the legacy settingsNamespace() helper was removed
 *  from newer dsh-settings, and 'proxy' is already a valid lowercase-hyphenated
 *  namespace identifier. */
const PROXY_NS = 'proxy'

/** Ordered placement of the proxy status section in the system prompt. */
const SECTION_ORDER = 55

/** Base path for the status HTTP API (client polls this). */
const ROUTE_BASE = '/dsh-proxy-pro/api'

/**
 * Mark one Config field live-editable.
 *
 * dsh >= 0.2 only accepts a settings write whose paths sit under a field whose
 * schema node carries `meta.volatile` (`volatileForm`/`isVolatilePath` in
 * dsh-settings); an unmarked schema answers `Plugin entry "…" has no volatile
 * fields` and every toggle bounces straight back (LESSONS §36). The guard keeps
 * the definition loadable on older schemastery builds without `.volatile()`.
 *
 * @param field - a schemastery field.
 * @returns the same field, marked volatile when the API exists.
 */
const volatile = (field) => (typeof field?.volatile === 'function' ? field.volatile() : field)

/** Composition-row configuration (also the settings schema). */
const Config = z.object({
  enabled: volatile(z.boolean().default(false)),
  // 'none' kept only for parsing pre-removal settings.yaml values; the UI and
  // proxy_config never produce it anymore (LESSONS §17.3e).
  mode: volatile(z.union([z.const('system'), z.const('custom'), z.const('rules'), z.const('none')]).default('system')),
  ruleSource: volatile(z.union([z.const('system'), z.const('custom')]).default('system')),
  proxyRules: volatile(z.string().default('')),
  customUrl: volatile(z.string().default('http://127.0.0.1:7890')),
  noProxy: volatile(z.string().default('localhost,127.0.0.1,::1')),
  // Deliberately NOT volatile: the poll interval is read once at apply time,
  // so promising a live edit here would be a lie. It stays a composition knob.
  systemPollMs: z.number().default(30000).min(0),
})

/** Every proxy environment name dsh-http-proxy's resolver can read. */
const PROXY_ENV_NAMES = [
  'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY',
  'http_proxy', 'https_proxy', 'all_proxy', 'no_proxy',
]

/**
 * The virtual environment snapshot for one effective state, or null when the
 * proxy is inactive. installProxyFromEnvironment resolves its policy purely
 * from this (env.get must return `{ value }` or undefined); the lower-case
 * names win in resolution, the upper-case ones are the published form.
 */
function proxyEnvMap(effective) {
  if (effective?.active !== true || effective.url === null || effective.url === undefined) return null
  const http = effective.http ?? effective.url
  const https = effective.https ?? effective.url
  const noProxy = effective.noProxy ?? ''
  return {
    HTTP_PROXY: http, HTTPS_PROXY: https, ALL_PROXY: effective.url, NO_PROXY: noProxy,
    http_proxy: http, https_proxy: https, all_proxy: effective.url, no_proxy: noProxy,
  }
}

/** Build the envLike snapshot `installProxyFromEnvironment` expects (LESSONS §4). */
function makeEnvLike(effective) {
  const map = proxyEnvMap(effective)
  return {
    get: (target) => {
      const value = map === null ? undefined : map[target]
      return value === undefined ? undefined : { value }
    },
  }
}

/** Panel and proxy_config edits share validation and one atomic settings update. */
function configPatch(input, current) {
  const patch = {}
  if (input.enabled !== undefined) patch.enabled = input.enabled === true
  if (input.mode !== undefined) {
    if (!['system', 'custom', 'rules'].includes(input.mode)) throw new Error('请选择系统代理、自定义地址或简单规则代理。')
    patch.mode = input.mode
  }
  if (input.ruleSource !== undefined) {
    if (!['system', 'custom'].includes(input.ruleSource)) throw new Error('规则的代理来源应为系统代理或自定义地址。')
    patch.ruleSource = input.ruleSource
  }
  if (input.proxyRules !== undefined) {
    parseProxyRules(input.proxyRules)
    patch.proxyRules = input.proxyRules.trim()
  }
  if (input.customUrl !== undefined) {
    const raw = String(input.customUrl).trim()
    patch.customUrl = raw ? normalizeProxyUrl(raw) : ''
    if (patch.customUrl === null) throw new Error('请填写有效的 HTTP 或 HTTPS 代理地址。')
  }
  if (input.noProxy !== undefined) patch.noProxy = String(input.noProxy).trim()
  const next = { ...current, ...patch }
  if (Object.keys(patch).length && next.mode === 'rules' && proxySource(next) === 'custom'
      && !normalizeProxyUrl(next.customUrl) && patch.enabled !== false) {
    throw new Error('请填写规则要使用的自定义代理地址。')
  }
  return patch
}

/** Build the agent-facing status text from the latest sync snapshot. */
function renderStatusText(snapshot) {
  const effective = snapshot?.effective
  const config = snapshot?.config
  if (effective === undefined || config === undefined) {
    return 'Proxy: not yet initialized.'
  }
  const active = effective.active === true
  const mode = config.mode ?? 'none'
  if (effective.reason === 'invalid-rules') {
    return '## Proxy status: invalid proxy rules. Correct proxyRules before using the network.'
  }
  if (effective.reason === 'install-failed') {
    return '## Proxy status: policy installation failed. Routing is unconfirmed. Check proxy_status before making network requests.'
  }
  if (!active) {
    const reason = effective.reason === 'system-proxy-off'
      ? 'the Windows system proxy is currently off'
      : effective.reason === 'invalid-custom-url'
        ? 'the custom proxy address is invalid'
        : effective.reason === 'mode-none'
          ? 'the mode is set to "none"'
          : 'the proxy switch is off'
    return [
      '## Proxy status: OFF',
      '',
      `Network traffic currently goes DIRECT (no proxy): ${reason}.`,
      'If a network operation fails and you suspect it needs a proxy, call `proxy_status` to confirm, then `proxy_set` with enabled=true — or `proxy_config` to change the mode, the address, or the direct/NO_PROXY list.',
    ].join('\n')
  }
  const source = proxySource(config) === 'system' ? 'Windows system proxy' : 'custom address'
  if (mode === 'rules') {
    return [
      '## Proxy status: simple rules ON, direct by default.',
      'Only these hosts use ' + source + ' ' + redactProxyUrl(effective.url) + ' (exact hosts, *. for subdomains, optional :port):',
      effective.rules.map(rule => rule.pattern).join(', ') || '(empty, all direct)',
      'Always direct (NO_PROXY takes priority): ' + effective.noProxy,
      'Use proxy_test to probe the selected route only.',
    ].join('\n')
  }
  return [
    '## Proxy status: ON',
    '',
    `The whole runtime (model requests, web_search/web_fetch, and all spawned tools) is routed through the proxy: ${redactProxyUrl(effective.url)} (${source}).`,
    '',
    `Bypass list (NO_PROXY, traffic goes direct): ${effective.noProxy || '(none)'}.`,
    '',
    'Implications you MUST respect:',
    '- Assume every outbound HTTP(S) request goes through this proxy unless the host is on the bypass list.',
    '- Localhost / 127.0.0.1 / ::1 and anything in the bypass list always go direct — use them for local services.',
    '- If an operation must NOT go through the proxy (an internal network target, a local server, a host the proxy would break), call `proxy_set` with enabled=false first, run the operation, then re-enable with enabled=true.',
    '- To change the configuration itself — switch between the system proxy and a custom address, or edit the direct/NO_PROXY list so some hosts bypass the proxy — call `proxy_config`; it persists the change and applies it immediately.',
    '- Do not silently retry failed proxy attempts with a different tool expecting a different route; check `proxy_status` and the failure reason first.',
  ].join('\n')
}

// classifyTargetFailure lives in proxy-core.js (pure logic, unit-tested) so the
// panel's verdict can name the undici cause instead of a bare "fetch failed".

// Forced-channel probing uses undici directly. Load lazily and never let a
// resolution failure block boot (LESSONS §14: boot must not depend on a new
// bare import).
let undiciPromise = null
function getUndici() {
  if (undiciPromise === null) {
    undiciPromise = import('undici').then((m) => m, () => null)
  }
  return undiciPromise
}

const PROBE_UA = 'dsh-proxy-pro/0.1'
const PROBE_TIMEOUT_MS = 6000

/**
 * 一个探测尝试：先 HEAD，HEAD 结论不可信（404/405/500/501）时再用 GET 复测——
 * 405/501 是「不支持该方法」，404 是网关不给 HEAD 注册路由时的伪装
 * （LESSONS §27：DashScope `HEAD /models` → 404，同路径 GET → 401），只用
 * HEAD 会把健康端点误判成「路径不存在」。`request` 是调用方的 fetch：两条
 * 通道都用 app undici 的 `und.fetch` 配同副本 dispatcher（LESSONS §22/§25
 * —— 绝不要把两份副本混在一起）。
 *
 * @returns classifyProbeStatus / classifyTargetFailure 的判定。
 */
async function probeHttp(request, target, dispatcher) {
  const attempt = async (method) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
    try {
      const init = { method, redirect: 'manual', signal: controller.signal, headers: { 'user-agent': PROBE_UA } }
      if (method === 'GET') init.headers.range = 'bytes=0-0'
      if (dispatcher !== undefined) init.dispatcher = dispatcher
      const res = await request(target, init)
      // A gateway may ignore Range and stream the entire resource. Only
      // the status is needed, so release the body before closing the pool.
      try { await res.body?.cancel() } catch { /* response already closed */ }
      return { res }
    } catch (error) {
      return { error }
    } finally {
      clearTimeout(timer)
    }
  }
  const head = await attempt('HEAD')
  if (head.error !== undefined) return classifyTargetFailure(head.error)
  const status = head.res.status
  if (!headNeedsGetRetry(status)) return classifyProbeStatus(status)
  const get = await attempt('GET')
  if (get.error !== undefined) {
    return { ...classifyTargetFailure(get.error), note: `HEAD 返回 ${status}，GET 复测失败。` }
  }
  const retried = classifyProbeStatus(get.res.status)
  retried.note = get.res.status === status
    ? `HEAD 与 GET 均返回 ${status}。`
    : `HEAD 返回 ${status}，GET 返回 ${get.res.status}，以 GET 为准。`
  return retried
}

/**
 * Force the probe down one specific channel, bypassing the routing policy:
 * `'proxy'` goes through the configured proxy unconditionally, `'direct'`
 * ignores the proxy entirely. Used by the panel diagnostic's 「使用代理」
 * checkbox so the user can decide whether a host belongs in NO_PROXY.
 */
async function forceChannelProbe(url, channel, proxyUrl) {
  const und = await getUndici()
  if (und === null) {
    return { ok: false, verdict: 'unusable', kind: 'unavailable', short: '强制通道不可用（undici 未能加载）',
      why: '宿主进程无法加载 app 侧 undici 包。',
      fix: '取消勾选「使用代理」改用策略通道，或重启 DSH；仍出现请反馈插件版本。' }
  }
  let dispatcher
  try {
    dispatcher = channel === 'direct'
      ? new und.Agent({ connections: 1 })
      : new und.ProxyAgent(proxyUrl)
  } catch (error) {
    return { ok: false, verdict: 'unusable', kind: 'bad-proxy', short: `代理地址无效：${String(error?.message ?? error)}`,
      why: '当前生效的代理地址不是有效的 http(s) 代理 URL。',
      fix: '在「代理配置」修复地址（mode = 自定义地址）或清空自定义地址。' }
  }
  try {
    // MUST issue the request with THIS undici copy. The host runs two copies —
    // Node's built-in `fetch` and the app's `undici` package — and a dispatcher
    // built by one handed to the other rejects with UND_ERR_INVALID_ARG
    // ("invalid onRequestStart method"); the panel rendered that as a bare
    // "fetch failed" for BOTH forced channels (LESSONS §22). und.fetch and the
    // Agent/ProxyAgent above come from the same import, so they always agree.
    return await probeHttp((u, i) => und.fetch(u, i), url, dispatcher)
  } finally {
    try { dispatcher.close?.().catch?.(() => {}) } catch { /* best effort */ }
  }
}

/**
 * 按已安装策略探测，与 web_fetch 走同一条路：用同一份 undici 的 fetch 加
 * 全局 dispatcher。策略通道不能用 Node 内置 `fetch`——全局 dispatcher 由
 * app 的 undici（installProxyFromEnvironment）安装，内置 fetch 拿它必然
 * UND_ERR_INVALID_ARG（LESSONS §25，A 组合；面板当时显示"dispatcher
 * rejected… mixed undici copies"）。
 */
async function policyProbe(target) {
  const und = await getUndici()
  if (und === null) {
    return { ok: false, verdict: 'unusable', kind: 'unavailable', short: '策略通道不可用（undici 未能加载）',
      why: '宿主进程无法加载 app 侧 undici 包。', fix: '重启 DSH；仍出现请反馈插件版本。' }
  }
  const dispatcher = typeof und.getGlobalDispatcher === 'function' ? und.getGlobalDispatcher() : undefined
  return probeHttp((u, i) => und.fetch(u, i), target, dispatcher)
}

/**
 * 按 web_fetch 的方式探测一个目标，**同时**强制走代理 + 强制直连两个通道，
 * 再把两侧结果综合成一条人话推荐（combineDualProbe）。
 *
 * 单侧探测无法判断被拒是谁干的（目标 or 代理?）——只有两侧对比才能得出
 * 方向性结论（直连通+代理失败 → 问题在代理一侧；代理通+直连失败 → 代理是
 * 唯一通路）。`channel` 保留兼容：'policy'/'proxy'/'direct' 仍是旧的单通道
 * 探测（HTTP API 的历史 useProxy 参数使用），默认 'dual' 走双通道并行。
 */
async function probeTarget(url, snapshot, channel = 'dual') {
  let parsed
  try {
    parsed = new URL(url)
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new TypeError('expected HTTP(S)')
  } catch {
    return { url, route: 'invalid', bypassed: false, channel,
      proxy: { ok: false, verdict: 'unusable', kind: 'invalid', short: 'URL 无效 — 需要 http(s)://主机/路径',
        why: '输入不是可解析的绝对 URL。', fix: '用完整形式，如 https://github.com/foo/bar。' },
      direct: { ok: false, verdict: 'unusable', kind: 'invalid', short: 'URL 无效 — 需要 http(s)://主机/路径',
        why: '输入不是可解析的绝对 URL。', fix: '用完整形式，如 https://github.com/foo/bar。' },
      verdict: 'both-bad', short: 'URL 无效', why: '输入不是可解析的绝对 URL。', fix: '用完整形式，如 https://github.com/foo/bar。' }
  }
  const effective = snapshot?.effective
  if (snapshot?.config.mode === 'rules') {
    // A dual probe would disclose an unlisted destination to the upstream
    // and contact a listed site directly. Only test the installed route.
    const { proxy, rule, bypassed } = ruleRoute(effective, parsed)
    if (snapshot.config.enabled && !effective.active) {
      return { url, route: 'unknown', rule, bypassed, channel: 'policy',
        probe: { ok: false, verdict: 'unusable', kind: 'unavailable', short: '规则未生效，未发送请求。请检查代理来源和设置。' } }
    }
    const route = proxy ? 'PROXIED ' + redactProxyUrl(proxy) : 'DIRECT'
    // Probe the chosen hop directly. The relay would turn local DNS and
    // connection failures into an indistinguishable HTTP 502.
    const probe = await forceChannelProbe(parsed, proxy ? 'proxy' : 'direct', proxy)
    if (!probe.ok && ['unreachable', 'gateway', 'server-error', 'other'].includes(probe.kind)) {
      probe.fix = proxy ? '请检查上游代理地址和代理日志。' : '请检查域名与本机网络。如果目标需要代理，请核对代理清单和直连名单。'
    }
    return { url, route, rule, bypassed, channel: 'policy', probe }
  }
  const proxyUrl = (parsed.protocol === 'https:' ? effective?.https : effective?.http) ?? effective?.url ?? ''
  let routeName = 'DIRECT'
  let bypassed = false
  try {
    const routeProbe = proxyRouteFor(parsed)
    routeName = routeProbe.proxied ? `PROXIED ${redactProxyUrl(routeProbe.proxy)}` : 'DIRECT'
    // Both schemes have a proxy when active. Reuse DSH's decision, including
    // forced loopback, wildcard, IPv6 and host:port matches.
    bypassed = effective?.active === true && !routeProbe.proxied
  } catch {
    routeName = 'unknown'
  }
  const viaProxy = () => proxyUrl === ''
    ? { ok: false, verdict: 'unusable', kind: 'bad-proxy', short: '当前快照里没有可用的代理地址',
        why: '代理开关处于关闭（或 Windows 系统代理关闭），没有可强制走代理的对象。',
        fix: '打开代理，或在「代理配置」里修复地址/模式。' }
    : forceChannelProbe(parsed, 'proxy', proxyUrl)

  // 兼容旧单通道调用（HTTP API 历史 useProxy 参数）
  if (channel === 'proxy' || channel === 'direct') {
    const probe = await (channel === 'proxy' ? viaProxy() : forceChannelProbe(parsed, 'direct', ''))
    return { url, route: routeName, bypassed, channel, probe, hint: keepaliveHint(probe.short, proxyUrl) }
  }
  if (channel === 'policy') {
    const probe = await policyProbe(parsed)
    return { url, route: routeName, bypassed, channel, probe }
  }

  // 双通道并行：强制走代理 + 强制直连，各自独立探测（互不干扰）
  const [proxyProbe, directProbe] = await Promise.all([viaProxy(), forceChannelProbe(parsed, 'direct', '')])
  const combined = combineDualProbe(proxyProbe, directProbe)
  return {
    url, route: routeName, bypassed, channel: 'dual',
    proxy: proxyProbe, direct: directProbe,
    hint: keepaliveHint(proxyProbe.short, proxyUrl),
    verdict: combined.verdict, short: combined.short,
    why: combined.why, fix: combined.fix,
    proxyBadge: combined.proxyBadge, directBadge: combined.directBadge,
  }
}

// ---- browser-trust fence (mirrors dsh's /api fence) ------------------------
// DSH 0.3 在调用路由前校验凭据和来源，第三个参数只由宿主提供。
// 仅旧式两参数调用需要检查 connection 或本地同源。

/** 解析请求所访问的 profile 地址，保留端口以区分并行运行的 profile。 */
function parseHostHeader(host) {
  if (typeof host !== 'string' || !host) return undefined
  try {
    return new URL(`http://${host}`)
  } catch {
    return undefined
  }
}

/** localhost | [::1] | any IPv4 in 127/8 — the loopback authority set. */
function isLoopbackHostname(hostname) {
  if (hostname === 'localhost' || hostname === '[::1]') return true
  const parts = hostname.split('.')
  return parts.length === 4 && parts[0] === '127'
    && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255)
}

/** True when the Host is loopback and any attached browser markers are same-origin. */
function isTrustedPanelRequest(headers) {
  const host = typeof headers?.get === 'function' ? headers.get('host') : headers?.host
  const hostUrl = parseHostHeader(host)
  if (!hostUrl || !isLoopbackHostname(hostUrl.hostname)) return false
  if (headers?.get && headers.get('sec-fetch-site') === 'cross-site') return false
  if (!headers?.get && headers?.['sec-fetch-site'] === 'cross-site') return false
  const originRaw = typeof headers?.get === 'function' ? headers.get('origin') : headers?.origin
  if (originRaw === undefined || originRaw === null || originRaw === '') return true
  try {
    // 与 DSH Connection 的校验保持一致：各 profile 只接受自己的 host:port。
    // Desktop 会把 dsh-app://app 改写为目标 Host 的 origin；无 Origin 的本地 CLI 仍兼容。
    return new URL(originRaw).host === hostUrl.host
  } catch {
    return false
  }
}

/** 在读取配置、请求体或启动诊断之前执行宿主准入检查。 */
function denyIfUntrusted(req, res, peer, ctx) {
  let rejection
  try {
    if (peer !== undefined) {
      // 与 DSH 的管理接口一致，分享会话中的访客不能读取凭据或修改全局代理。
      if (peer?.principal?.kind === 'owner' && peer.signal?.aborted === false) return false
      rejection = peer?.signal?.aborted === true ? 401 : 403
    } else {
      const connection = ctx.get('connection')
      if (connection == null) rejection = isTrustedPanelRequest(req.headers) ? undefined : 403
      else if (typeof connection.admit === 'function') {
        // 0.4: isTrustedRequest checks origin only. Require authenticated ownership.
        const admission = connection.admit(req)
        if (admission?.rejection === undefined && admission?.peer?.principal?.kind === 'owner'
          && admission.peer.signal?.aborted === false) return false
        rejection = admission?.rejection === 401 ? 401 : 403
      }
      else if (typeof connection.requestRejection === 'function') rejection = connection.requestRejection(req)
      else rejection = 403
    }
  } catch { rejection = 403 }
  if (rejection === undefined) return false
  try {
    res.writeHead(rejection, { 'content-type': 'text/plain; charset=utf-8' })
    res.end(rejection === 401 ? 'unauthorized' : 'forbidden')
  } catch {
    /* client gone */
  }
  return true
}

/**
 * Cordis plugin body.
 * @param ctx - registrant context.
 * @param config - validated composition configuration.
 */
async function apply(ctx, config) {
  const systemProxyReader = makeSystemProxyReader(execFileAsync)
  let source = () => config
  let snapshot = undefined
  let httpProxyPolicy = undefined
  let relay
  let syncing = null
  let disposed = false
  let haveApplied = false
  let lastAppliedKey = undefined
  let pollTimer = undefined
  let lastSystemFacts = null

  /** Read all inputs (config + system facts), apply, and record the snapshot. */
  const sync = async () => {
    if (disposed) return
    // Snapshot the inputs before awaiting the registry or transport.
    const resolved = { ...source() }
    let systemProxy = null
    if (proxySource(resolved) === 'system' && resolved.enabled === true) {
      try {
        systemProxy = await systemProxyReader()
        lastSystemFacts = systemProxy
      } catch (error) {
        ctx.logger.warn('dsh-proxy-pro: reading the Windows system proxy failed: %s', String(error))
      }
    }
    const effective = resolveProxyState(resolved, systemProxy)
    const active = effective.active === true && effective.url !== null
    // Idempotency (LESSONS §17): when the effective transport is unchanged we
    // refresh the rich snapshot but MUST NOT rebuild env/dispatcher — sync is
    // a rebuild only when the effective state actually changed. Pollers may
    // call requestSync() freely; the cost of an unchanged pass is a snapshot.
    // http/https are part of the key: a https-only change (same url) must
    // still rebuild so HTTPS_PROXY actually switches (review fix, 2026-09-17).
    const effKey = JSON.stringify([active, effective.url, effective.http, effective.https, effective.noProxy,
      effective.reason, effective.rules])
    if (lastAppliedKey !== undefined && lastAppliedKey === effKey) {
      snapshot = { config: resolved, effective, systemProxy, at: new Date().toISOString() }
      ctx.emit('dsh-proxy-pro/status', summarize(snapshot))
      return
    }
    // Guard: while we have never applied anything, OFF stays a transport
    // no-op so boot with the default switch never touches env/dispatcher
    // (coexistence with dsh-plugin-proxy during migration, NFR-4).
    if (!active && !haveApplied) {
      snapshot = { config: resolved, effective, systemProxy, at: new Date().toISOString() }
      ctx.emit('dsh-proxy-pro/status', summarize(snapshot))
      return
    }
    if (active) haveApplied = true
    // Single transport channel: installProxyFromEnvironment owns process.env,
    // the global dispatcher, and the module-level policy that proxyRouteFor()
    // reads. Uninstall the previous policy before (re)installing so the
    // package's active/installed state never goes stale (LESSONS §4).
    try {
      if (httpProxyPolicy !== undefined) {
        // Do NOT await the disposer: it restores dispatcher + env synchronously
        // (setGlobalDispatcher / restoreEnv run before the first await inside),
        // then awaits agent.close() — undici's graceful close drains every
        // keep-alive connection, which with the whole desktop's traffic in
        // flight can block this turn for seconds. Fire it, keep the install
        // serial, and let the pool drain in the background (LESSONS §17.3b).
        const dispose = httpProxyPolicy
        httpProxyPolicy = undefined
        void dispose().catch(() => {})
      }
      relay?.close(true)
      relay = undefined
      if (active && effective.rules) relay = await startRuleRelay(effective)
      // Keep the temporary relay credential out of snapshots, tools and prompts.
      const envLike = makeEnvLike(relay ? { active, url: relay.url, https: relay.https, noProxy: effective.noProxy } : effective)
      httpProxyPolicy = await installProxyFromEnvironment(envLike, (m) => ctx.logger.warn('dsh-proxy-pro: dsh-http-proxy: %s', m))
      lastAppliedKey = effKey
    } catch (error) {
      // The previous policy was detached. Even a switch back to its config
      // must install again, and the requested policy is not effective yet.
      lastAppliedKey = undefined
      relay?.close()
      relay = undefined
      lastSystemFacts = null
      Object.assign(effective, { active: false, url: null, http: null, https: null, reason: 'install-failed' })
      ctx.logger.warn('dsh-proxy-pro: applying the proxy policy failed: %s', String(error))
    }
    snapshot = { config: resolved, effective, systemProxy, at: new Date().toISOString() }
    ctx.emit('dsh-proxy-pro/status', summarize(snapshot))
  }

  // Concurrent readers share a pass. If an edit arrived during that pass,
  // every caller waits for the latest settings before reporting success.
  const requestSync = async () => {
    while (!disposed) {
      if (syncing === null) syncing = sync().finally(() => { syncing = null })
      await syncing
      const current = source()
      if (['enabled', 'mode', 'customUrl', 'noProxy', 'ruleSource', 'proxyRules'].every(key => snapshot?.config[key] === current[key])) return
    }
  }

  // Configuration source — two settings generations (LESSONS §26, §33):
  //  - dsh <= 0.1.x: a per-plugin namespace registered through the settings
  //    service (register(ns, schema, {base}) → scope.get()/watch()).
  //  - dsh >= 0.2: register()/watch() are gone. The plugin's OWN composition
  //    entry IS the settings form (namespace = entry id, schema = this Config),
  //    writes go through settings.update(entryId, patch), the live values are
  //    the Config's volatile references, and Loader announces a volatile-only
  //    commit with `loader/volatile-update`.
  const settingsService = ctx.get('settings')
  const configEditor = ctx.get('configEditor')
  const legacyRegister = typeof settingsService?.register === 'function'
  const entryId = resolveEntryId(ctx, configEditor)
  if (legacyRegister) {
    const proxyScope = settingsService.register(PROXY_NS, Config, { base: config })
    source = () => proxyScope.get()
    proxyScope.watch(() => {
      void requestSync().catch(() => {})
    })
  } else if (typeof settingsService?.update === 'function') {
    // Documented volatile contract (cordis README, dsh-settings README, and the
    // host Service/Event Inspect providers — LESSONS §36/§38): resolved
    // `.volatile()` fields are `Volatile<T>` references read through `.get()`,
    // and a volatile-only edit is committed into that same reference. The
    // catalogued notification is `settings/document-updated(ns, revision)`; the
    // loader also emits its internal `loader/volatile-update` on this fiber, so
    // both are observed (sync is idempotent).
    source = () => readProxyConfig(config)
    ctx.on('settings/document-updated', (ns) => {
      if (ns === entryId) void requestSync().catch(() => {})
    })
    ctx.on('loader/volatile-update', () => {
      void requestSync().catch(() => {})
    })
  }
  // We ship our own settings page (代理配置), so opt out of the auto-generated
  // form — the documented pattern is an effect inside an injected child, so a
  // late-loading Settings service still picks the policy up.
  if (typeof ctx.inject === 'function') {
    ctx.inject(['settings'], (child) => {
      child.effect(() => {
        try {
          return child.settings.configure({ auto: false }, ctx.fiber)
        } catch (error) {
          ctx.logger.warn('dsh-proxy-pro: settings page policy not applied: %s', String(error))
          return () => {}
        }
      }, 'dsh-proxy-pro: settings page policy')
    })
  }
  // Without either generation the plugin still runs read-only on the
  // composition config (source keeps returning it).

  /** Whether this composition can persist a configuration write at all: a
   *  read-only composition must not offer enabled controls in the panel. */
  const settingsWritable = settingsService !== undefined
    && (legacyRegister || typeof settingsService.update === 'function')

  /** Persist one config patch through whichever settings generation is present. */
  const writeSettings = async (patch) => {
    if (!settingsWritable) {
      throw new Error('the settings service is unavailable in this composition — change the proxy configuration in the composition instead')
    }
    await settingsService.update(legacyRegister ? PROXY_NS : entryId, patch)
  }

  // ---------- Agent tools ----------

  ctx.tools.register(defineTool({
    name: 'proxy_status',
    description: 'Show the current proxy state of this runtime: whether traffic goes through a proxy, the effective proxy address, the NO_PROXY bypass list, and the source of the setting. Call this before any network operation where the proxy route matters, and whenever a network operation fails unexpectedly.',
    parameters: {},
    output: {
      schema: PROXY_STATUS_SCHEMA,
      render: (_args, value) => {
        const head = value.active
          ? `Proxy ON — ${value.url} (${value.source === 'system' ? 'system' : 'custom'})`
          : `Proxy inactive (${value.reason})`
        const lines = [head, `NO_PROXY bypass: ${value.noProxy || '(none)'}`]
        if (value.mode === 'rules') lines.push('Direct by default. Proxy list: ' + (value.proxyRules || '(empty)'))
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    execute: async () => {
      await requestSync()
      return summarize(snapshot)
    },
    presentCall: () => ({
      card: 'generic',
      title: 'Proxy status',
      kind: 'other',
      rawInput: {},
    }),
  }))

  ctx.tools.register(defineTool({
    name: 'proxy_set',
    description: 'Turn the proxy on or off for the whole runtime. Use enabled=false when an operation must go DIRECT (an internal/intranet target, a local server, or a host the proxy would break), then re-enable with enabled=true afterwards. The change is persisted and takes effect immediately for model requests, web fetches, and spawned tools.',
    parameters: PROXY_SET_PARAMETERS,
    output: {
      schema: PROXY_STATUS_SCHEMA,
      render: (_args, value) => [{
        type: 'text',
        text: value.active
          ? `Proxy enabled — ${value.url} (${value.source === 'system' ? 'system' : 'custom'})`
          : `Proxy inactive (${value.reason})`,
      }],
    },
    execute: async (args) => {
      try {
        await writeSettings({ enabled: args.enabled === true })
      } catch (error) {
        throw new Error(`proxy_set: ${error?.message ?? error}`)
      }
      await requestSync()
      return summarize(snapshot)
    },
    presentCall: (args) => ({
      card: 'generic',
      title: `Proxy ${args.enabled === true ? 'on' : 'off'}`,
      kind: 'other',
      rawInput: args,
    }),
  }))

  ctx.tools.register(defineTool({
    name: 'proxy_test',
    description: 'In rules mode only probe the selected route. Diagnose whether a target URL will route through the proxy or direct, and probe actual connectivity. Use when a fetch/git/curl to a host fails unexpectedly: it reports the route web_fetch will take (PROXIED vs DIRECT), whether the host is bypassed by NO_PROXY, a live connectivity probe, and an NTLM keepalive hint when the proxy asks for authentication.',
    parameters: PROXY_TEST_PARAMETERS,
    output: {
      schema: PROXY_TEST_SCHEMA,
      render: (_args, value) => {
        if (value.channel === 'policy') {
          const reason = value.route === 'unknown' ? '规则未生效' : value.bypassed ? '直连名单优先' : value.rule ? '命中 ' + value.rule : '未命中代理清单'
          return [{ type: 'text', text: [value.route + ' · ' + reason, value.probe.short, value.probe.note,
            value.probe.why, value.probe.fix].filter(Boolean).join('\n') }]
        }
        const badge = (b) => (b?.tone === 'ok' ? '🟢' : b?.tone === 'warn' ? '🟡' : '🔴') + ' ' + (b?.text ?? '未知')
        const lines = [
          `路由: ${value.route}`,
          `NO_PROXY 命中: ${value.bypassed}`,
          `状态码: 走代理 ${value.proxy?.status ?? '—'} · 直连 ${value.direct?.status ?? '—'}`,
          `走代理: ${badge(value.proxyBadge)}`,
          `直连:   ${badge(value.directBadge)}`,
          `结论: ${value.short ?? '未知'}`,
        ]
        if (value.proxy?.note) lines.push(`代理复测：${value.proxy.note}`)
        if (value.direct?.note) lines.push(`直连复测：${value.direct.note}`)
        if (value.why) lines.push(`可能原因: ${value.why}`)
        if (value.fix) lines.push(`挽救措施: ${value.fix}`)
        if (value.hint) lines.push(`提示: ${value.hint}`)
        return [{ type: 'text', text: lines.join('\n') }]
      },
    },
    execute: async (args) => {
      await requestSync()
      return probeTarget(String(args.url ?? ''), snapshot)
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Proxy test',
      kind: 'other',
      rawInput: args,
    }),
  }))

  ctx.tools.register(defineTool({
    name: 'proxy_config',
    description: 'Read or change the proxy configuration: the switch (enabled), the mode (system / custom / rules), ruleSource and proxyRules, the custom proxy address, and the NO_PROXY direct-connection list. Call it with no arguments to read the current configuration, or with any subset of fields to change them. Changes are persisted and take effect immediately for model requests, web fetches, and spawned tools. Use `proxy_set` for a plain on/off toggle, and `proxy_test` to check how one URL routes.',
    parameters: PROXY_CONFIG_PARAMETERS,
    output: {
      schema: PROXY_STATUS_SCHEMA,
      render: (_args, value) => [{
        type: 'text',
        text: (value.mode === 'rules' ? 'Direct by default. Proxy list: ' + (value.proxyRules || '(empty)') + '\n' : '') + (value.active
          ? `Proxy config — mode=${value.mode}, ${value.url} (${value.source === 'system' ? 'system' : 'custom'}), bypass: ${value.noProxy || '(none)'}`
          : `Proxy config — inactive (${value.reason}); mode=${value.mode}, bypass: ${value.noProxy || '(none)'}`),
      }],
    },
    execute: async (args) => {
      try {
        const patch = configPatch(args, source())
        if (Object.keys(patch).length > 0) await writeSettings(patch)
      } catch (error) {
        throw new Error('proxy_config: ' + error.message)
      }
      await requestSync()
      return summarize(snapshot)
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Proxy config',
      kind: 'other',
      rawInput: args,
    }),
  }))

  // The model must always know whether the proxy is in force.
  ctx.systemPrompt.section({
    name: 'dsh-proxy-pro:status',
    order: SECTION_ORDER,
    text: () => renderStatusText(snapshot),
  })

  // ---------- Status HTTP API (for the client UI) ----------
  const sendJson = (res, status, body) => {
    try {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(body))
    } catch {
      /* client gone */
    }
  }
  const readJsonBody = async (req, maxBytes = 2 * 1024 * 1024) => {
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > maxBytes) throw new Error('request body too large')
      chunks.push(chunk)
    }
    const text = Buffer.concat(chunks).toString('utf8')
    if (!text) return {}
    try {
      return JSON.parse(text)
    } catch {
      return {}
    }
  }

  /**
   * Register the status/config HTTP API on the web server.
   *
   * dsh 0.2 mounts `webServer` AFTER plugin rows have applied, so reading
   * `ctx.get('webServer')` once inside apply() returned undefined and this
   * whole block was skipped silently — the panel then reported "宿主未提供
   * 配置接口" while everything else looked healthy (LESSONS §35). The 0.2
   * idiom is `ctx.inject([...], (child) => …)`: it runs as soon as the service
   * exists (immediately when it already does). The direct read stays as the
   * fallback for older cores.
   */
  let apiRegistered = false
  const registerApi = (webServer) => {
    if (apiRegistered || webServer === undefined || typeof webServer.register !== 'function') return false
    try {
      const unregisterRoute = webServer.register({
        kind: 'prefix',
        path: ROUTE_BASE,
        auth: 'required',
        handler: async (req, res, peer) => {
          if (denyIfUntrusted(req, res, peer, ctx)) return
          const url = new URL(req.url ?? '/', 'http://localhost')
          const is = (p, m) => url.pathname === `${ROUTE_BASE}${p}` && req.method === m
          try {
            if (is('/status', 'GET')) {
              // Pull-triggered refresh: requestSync is idempotent — when the
              // effKey is unchanged it only refreshes the snapshot (no
              // dispatcher/env rebuild); only a real system-proxy change
              // reinstalls. So refreshing here is cheap and every pull serves
              // fresh facts. This is safe where the pre-096e431 /status was
              // not: that one reinstalled UNCONDITIONALLY on every pull and
              // dragged the desktop down (LESSONS §17). The 30s host poll
              // still owns unattended following (page-closed changes); this
              // exists only to serve the viewer.
              await requestSync()
              sendJson(res, 200, { ok: true, status: summarize(snapshot) })
              return
            }
            if (is('/route', 'GET')) {
              const target = url.searchParams.get('url') ?? ''
              // useProxy 保留兼容：'1'/'0' 走旧的单通道强制；无参数（新版面板）走双通道
              const useProxy = url.searchParams.get('useProxy')
              const channel = useProxy === '1' ? 'proxy' : useProxy === '0' ? 'direct' : 'dual'
              await requestSync()
              const result = await probeTarget(target, snapshot, channel)
              sendJson(res, 200, { ok: true, ...result })
              return
            }
            if (is('/toggle', 'POST')) {
              const body = await readJsonBody(req)
              try {
                await writeSettings({ enabled: body.enabled === true })
              } catch (error) {
                sendJson(res, 503, { ok: false, error: String(error?.message ?? error) })
                return
              }
              await requestSync()
              sendJson(res, 200, { ok: true, status: summarize(snapshot) })
              return
            }
            // Editable configuration for the client panel. dsh >= 0.2 removed
            // the browser settings transport (`ctx.settingsScope`), so the panel
            // reads and writes through this API instead (LESSONS §33).
            if (is('/config', 'GET')) {
              sendJson(res, 200, { ok: true, ...configPayload(source(), settingsWritable) })
              return
            }
            if (is('/config', 'POST')) {
              const body = await readJsonBody(req)
              let patch
              try {
                patch = configPatch(body, source())
              } catch (error) {
                sendJson(res, 400, { ok: false, error: error.message })
                return
              }
              try {
                if (Object.keys(patch).length > 0) await writeSettings(patch)
              } catch (error) {
                sendJson(res, 503, { ok: false, error: String(error?.message ?? error) })
                return
              }
              await requestSync()
              sendJson(res, 200, { ok: true, ...configPayload(source(), settingsWritable), status: summarize(snapshot) })
              return
            }
            sendJson(res, 404, { ok: false, error: 'not found' })
          } catch (error) {
            sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
          }
        },
      })
      ctx.effect(() => () => { try { unregisterRoute?.() } catch { /* best effort */ } }, 'dsh-proxy-pro: route cleanup')
      apiRegistered = true
      ctx.logger.info('dsh-proxy-pro: status API registered on %s', ROUTE_BASE)
      return true
    } catch (error) {
      ctx.logger.warn('dsh-proxy-pro: webServer unavailable — status API disabled: %s', String(error))
      return false
    }
  }

  // Late-bound registration (dsh 0.2 mounts webServer after plugin rows).
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (childCtx) => { registerApi(childCtx.webServer) })
  }
  // Older cores where the service is already present at apply time.
  registerApi(ctx.get('webServer'))

  // Follow the Windows system proxy at runtime (change-only re-apply).
  if (config.systemPollMs > 0) {
    pollTimer = setInterval(async () => {
      if (disposed) return
      const resolved = source()
      if (proxySource(resolved) !== 'system' || resolved.enabled !== true) return
      let facts
      try {
        facts = await systemProxyReader()
      } catch {
        return
      }
      if (lastSystemFacts !== null && systemFactsEqual(lastSystemFacts, facts)) return
      void requestSync().catch(() => {})
    }, config.systemPollMs)
    pollTimer.unref?.()
  }

  // Tear down: restore env, dispatcher, and dsh-http-proxy policy. If a sync
  // is still in flight (e.g. a status-API request), uninstall chained AFTER it
  // — otherwise a late install would leak a policy that teardown already
  // skipped (review fix, 2026-09-17).
  ctx.effect(() => {
    return () => {
      disposed = true
      if (pollTimer !== undefined) clearInterval(pollTimer)
      const detach = () => {
        relay?.close()
        relay = undefined
        if (httpProxyPolicy === undefined) return
        const policy = httpProxyPolicy
        httpProxyPolicy = undefined
        void Promise.resolve(policy()).catch(() => {})
      }
      if (syncing !== null) {
        void Promise.resolve(syncing).catch(() => {}).finally(detach)
      } else {
        detach()
      }
    }
  }, 'dsh-proxy-pro: cleanup')

  // Loader 等待 apply 完成后再开放能力；首次模型请求前应用保存的配置。
  // 先登记清理逻辑，以覆盖初始化期间卸载的情况。默认关闭时仍不碰现有传输。
  await requestSync()
}

export { Config, apply, inject, name }
