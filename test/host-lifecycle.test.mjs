import { test } from 'node:test'
import assert from 'node:assert/strict'
import { harness } from './helpers/host.mjs'
import { transport } from './helpers/host-dependencies.mjs'
import { registerHooks } from 'node:module'
import { probes } from './helpers/probe-transport.mjs'

test('panel validation provides stable codes and positions without translating or echoing submitted values', async t => {
  const h = harness(t)
  assert.equal(await h.start(), undefined, 'Cordis 4.3.1 启动结果必须是有效的 effect')
  for (const [patch, code, index] of [
    [{ mode: 'invalid' }, 'invalidMode'],
    [{ ruleSource: 'invalid' }, 'invalidSource'],
    [{ customUrl: 'socks5://private:1234' }, 'invalidAddress'],
    [{ mode: 'rules', ruleSource: 'custom', customUrl: '' }, 'missingUpstream'],
    [{ proxyRules: 'private'.repeat(3000) }, 'rulesTooLong'],
    [{ proxyRules: 'a.example,b.example,http://private/path' }, 'invalidRule', 3],
  ]) {
    const response = await h.request('POST', '/config', {}, patch)
    assert.equal(response.status, 400)
    const data = JSON.parse(response.body)
    assert.equal(data.errorCode, code)
    assert.equal(data.errorIndex, index)
    assert.match(data.error, /\p{Script=Han}/u)
    assert.doesNotMatch(response.body, /private|test-password/)
  }
  assert.deepEqual(h.writes, [])
})

test('panel diagnostics return redacted display data without changing the default route or tool response', async t => {
  const network = new URL('./helpers/probe-transport.mjs', import.meta.url).href
  const hooks = registerHooks({ resolve(specifier, context, next) {
    return specifier === 'undici' ? { url: network, shortCircuit: true } : next(specifier, context)
  } })
  t.after(() => hooks.deregister())
  const h = harness(t)
  await h.start()
  Object.assign(probes, { proxy: 407, calls: [], direct: method => {
    if (method === 'HEAD') return { status: 500 }
    throw new Error('fetch failed', { cause: { code: 'ENOTFOUND' } })
  } })
  const url = 'https://host.example/'
  const path = '/route?url=' + encodeURIComponent(url)
  const response = await h.request('GET', path + '&details=1')
  const { details, ok, ...result } = JSON.parse(response.body)
  assert.equal(ok, true)
  assert.doesNotMatch(response.body, /test-password/)
  assert.deepEqual(probes.calls.map(call => call.method), ['HEAD', 'HEAD', 'GET'])
  assert.equal(details?.example, 'http://proxy.example:8080')
  assert.deepEqual(details.direct, { head: 500, failure: 'dns', code: 'ENOTFOUND' })
  assert.deepEqual(JSON.parse((await h.request('GET', path)).body), { ok, ...result })
  assert.deepEqual(await h.tools.get('proxy_test').execute({ url }), result)
})

test('启动即应用已开启的自定义代理，连接参数保留认证和内网直连名单', async (t) => {
  const h = harness(t)
  await h.start()
  assert.equal(transport.installs.length, 1)
  assert.equal(transport.installs[0].HTTP_PROXY, h.config.customUrl)
  assert.equal(transport.installs[0].HTTPS_PROXY, h.config.customUrl)
  assert.ok(transport.installs[0].NO_PROXY.includes('*.intranet.example'))
})

test('代理策略安装失败时报告未生效，恢复原设置也要重新安装', async (t) => {
  const h = harness(t)
  await h.start()
  const original = h.config.customUrl
  transport.failNext = true
  const result = await h.tools.get('proxy_config').execute({ customUrl: 'http://other.example:8080' })
  assert.equal(result.active, false)
  assert.equal(result.reason, 'install-failed')
  assert.equal(result.url, '')
  assert.doesNotMatch(h.sections[0].text(), /goes DIRECT|proxy switch is off/)
  const restored = await h.tools.get('proxy_config').execute({ customUrl: original })
  assert.equal(restored.active, true)
  assert.equal(transport.installs.at(-1).HTTPS_PROXY, original)
})

test('关闭状态启动不改写传输，但状态提示已完成初始化', async (t) => {
  const h = harness(t, { enabled: false })
  await h.start()
  assert.equal(transport.installs.length, 0)
  assert.match(h.sections[0].text(), /OFF/)
})

test('系统模式启动保留分协议代理和 Windows 内网直连项', async (t) => {
  const h = harness(t, { mode: 'system' })
  await h.start()
  assert.equal(transport.installs.length, 1)
  assert.equal(transport.installs[0].HTTP_PROXY, 'http://proxy.example:8080')
  assert.equal(transport.installs[0].HTTPS_PROXY, 'http://secure-proxy.example:8443')
  assert.ok(transport.installs[0].NO_PROXY.includes('*.intranet.example'))
})

test('模型状态和系统提示不泄漏代理认证，编辑表单仍能保留原始配置', async (t) => {
  const h = harness(t)
  await h.start()
  const status = await h.tools.get('proxy_status').execute()
  assert.ok(!JSON.stringify(status).includes('test-password'))
  assert.ok(!h.sections[0].text().includes('test-password'))
  const form = JSON.parse((await h.request('GET', '/config')).body)
  assert.equal(form.config.customUrl, h.config.customUrl)
  assert.equal(transport.installs.at(-1).HTTP_PROXY, h.config.customUrl)
})

test('不同端口的本地网页不能修改配置，桌面桥接的同源请求仍能写入', async (t) => {
  const h = harness(t, { enabled: false })
  await h.start()
  const denied = await h.request('POST', '/config', {
    origin: 'http://127.0.0.1:45678', 'sec-fetch-site': 'same-site',
  }, { noProxy: 'attacker.example' })
  assert.equal(denied.status, 403)
  assert.equal(h.writes.length, 0)
  const allowed = await h.request('POST', '/config', {
    origin: 'http://127.0.0.1:3080', 'sec-fetch-site': 'same-origin',
  }, { noProxy: '*.intranet.example' })
  assert.equal(allowed.status, 200)
  assert.equal(h.config.noProxy, '*.intranet.example')
  assert.equal((await h.request('GET', '/status')).status, 200)
})

test('双 profile 使用各自端口时都可访问，共用上游代理不放宽配置写权限', async (t) => {
  const desktop = harness(t, { enabled: false }, '127.0.0.1:3080')
  const development = harness(t, { enabled: false }, '127.0.0.1:3081')
  await desktop.start()
  await development.start()
  for (const [profile, ownPort, otherPort] of [[desktop, 3080, 3081], [development, 3081, 3080]]) {
    const own = await profile.request('POST', '/config', {
      origin: `http://127.0.0.1:${ownPort}`, 'sec-fetch-site': 'same-origin',
    }, { customUrl: 'http://shared-proxy.example:8080' })
    assert.equal(own.status, 200)
    const other = await profile.request('POST', '/config', {
      origin: `http://127.0.0.1:${otherPort}`, 'sec-fetch-site': 'same-site',
    }, { customUrl: 'http://unexpected.example:8080' })
    assert.equal(other.status, 403)
    assert.equal(profile.config.customUrl, 'http://shared-proxy.example:8080')
  }
})

test('DSH 0.3 已认证的面板可以读取和修改配置，失效身份不能写入', async (t) => {
  const h = harness(t, { enabled: false }, 'dsh.example.com:3003')
  h.services.connection = {}
  await h.start()
  const controller = new AbortController()
  const peer = { principal: { kind: 'owner' }, signal: controller.signal }
  const guest = { principal: { kind: 'guest' }, signal: controller.signal }
  assert.equal((await h.request('GET', '/config', {}, {}, guest)).status, 403)
  assert.equal((await h.request('POST', '/config', {}, { noProxy: 'bad' }, guest)).status, 403)
  assert.equal(h.writes.length, 0)
  assert.equal((await h.request('GET', '/config', {}, {}, peer)).status, 200)
  assert.equal((await h.request('POST', '/config', {}, { noProxy: 'new.internal' }, peer)).status, 200)
  controller.abort()
  assert.equal((await h.request('POST', '/config', {}, { noProxy: 'bad' }, peer)).status, 401)
  assert.equal((await h.request('GET', '/config', {}, {}, {})).status, 403)
  assert.equal((await h.request('GET', '/config', { peer: 'forged' })).status, 403)
  assert.equal(h.config.noProxy, 'new.internal')
})

test('面板按请求读取宿主 connection，可信域名可访问且未认证不能改配置', async (t) => {
  const h = harness(t, { enabled: false }, 'dsh.example.com:3003')
  await h.start()
  assert.equal((await h.request('GET', '/config')).status, 403)
  let calls = 0
  h.services.connection = { admit(req) {
    calls++
    assert.equal(req.headers.host, 'dsh.example.com:3003')
    if (req.headers['sec-fetch-site'] === 'cross-site') return { rejection: 403 }
    if (req.headers.origin && req.headers.origin !== 'https://dsh.example.com:3003') return { rejection: 403 }
    if (req.headers.cookie !== 'authenticated') return { rejection: 401 }
    return { peer: { principal: { kind: 'owner' }, signal: new AbortController().signal } }
  } }
  const headers = { cookie: 'authenticated', origin: 'https://dsh.example.com:3003' }
  assert.equal((await h.request('GET', '/config', headers)).status, 200)
  const denied = await h.request('POST', '/config', {}, { customUrl: 'http://attacker.example' })
  assert.equal(denied.status, 401)
  assert.equal(denied.body, 'unauthorized')
  assert.equal(h.writes.length, 0)
  assert.equal((await h.request('GET', '/config', { ...headers, 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal((await h.request('GET', '/config', { ...headers, origin: 'https://evil.example' })).status, 403)
  assert.equal((await h.request('POST', '/config', headers, { noProxy: '*.internal' })).status, 200)
  assert.equal(h.config.noProxy, '*.internal')
  assert.equal(calls, 5)
})

test('宿主拒绝或校验异常时，loopback 请求也不能绕过认证读取配置', async (t) => {
  const h = harness(t, { enabled: false })
  await h.start()
  h.services.connection = { admit: () => ({ rejection: 401 }) }
  assert.equal((await h.request('GET', '/config')).status, 401)
  h.services.connection = {}
  assert.equal((await h.request('GET', '/config')).status, 403)
  h.services.connection = { admit() { throw Error('宿主校验不可用') } }
  assert.equal((await h.request('POST', '/config', {}, { noProxy: 'unexpected' })).status, 403)
  assert.equal(h.writes.length, 0)
})

test('应用旧配置尚未完成时关闭代理，等待的请求必须收到最终策略', async t => {
  const h = harness(t, { enabled: false })
  await h.start()
  let release, started
  const waiting = new Promise(resolve => { started = resolve })
  transport.beforeInstall = () => new Promise(resolve => {
    transport.beforeInstall = undefined
    release = resolve
    started()
  })
  const enabling = h.request('POST', '/config', {}, { enabled: true })
  await waiting
  const stopping = h.request('POST', '/config', {}, { enabled: false })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(h.config.enabled, false)
  release()
  const responses = await Promise.all([enabling, stopping])
  const result = JSON.parse(responses[1].body)
  assert.equal(result.config.enabled, false)
  assert.equal(result.status.active, false)
  assert.equal(transport.installs.at(-1).HTTPS_PROXY, undefined)
})

test('DSH 0.4 两参数路由只接受通过 admit 的有效所有者', async (t) => {
  const h = harness(t, { enabled: false })
  await h.start()
  const request = () => h.request('GET', '/config')
  delete h.services.connection
  assert.equal((await request()).status, 403)
  h.services.connection = { requestRejection: () => undefined, isTrustedRequest: () => true }
  assert.equal((await request()).status, 403)
  let result = { rejection: 401 }
  h.services.connection.admit = () => result
  assert.equal((await request()).status, 401)
  const controller = new AbortController()
  result = { peer: { principal: { kind: 'guest' }, signal: controller.signal } }
  assert.equal((await request()).status, 403)
  result.peer.principal.kind = 'owner'
  assert.equal((await request()).status, 200)
  controller.abort()
  assert.equal((await request()).status, 403)

})
