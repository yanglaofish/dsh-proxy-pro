/**
 * dsh-proxy-pro — browser face.
 *
 * Two contributions:
 * 1. A capsule proxy button in the conversation header
 *    (`conversation.session.header.utilities`): green/red status dot with a
 *    live label, one click toggles the master `enabled` switch.
 * 2. A dedicated Settings page (`settings.section`, label 代理管理): runtime
 *    facts (active / url / reason — from the host's /dsh-proxy-pro/api,
 *    NOT derived from settings), the editable config fields (mode / custom
 *    URL / NO_PROXY), and a per-URL route diagnostic.
 *
 * Both read and write configuration through the host's own
 * `/dsh-proxy-pro/api/config` endpoint (the browser settings transport
 * `ctx.settingsScope` was removed in dsh 0.2 — LESSONS §33); runtime facts
 * come from the same-origin `/dsh-proxy-pro/api` endpoints served by the host
 * half (browser-trust fenced, see lib/index.js).
 *
 * This hand-written module mirrors the loader format the in-repo client
 * bundles emit (window.__ModuleLoader__.load with a CommonJS factory): react
 * is required through the app's module table, no JSX, no bundler, no TS.
 *
 * The registration id MUST be the PACKAGE name: dsh-client-modules stores the
 * factory under stripClientSuffix(id) and later looks it up by the graph row
 * id (= package name). Registering "dsh-proxy-pro/client" (the pre-scope name)
 * throws 'bundle ... loaded without registering "@yanglaofish/dsh-proxy-pro"
 * via __ModuleLoader__.load' (see docs/LESSONS.md §18).
 */
window.__ModuleLoader__.load({
  id: "@yanglaofish/dsh-proxy-pro",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    var react = require("react");
    var useState = react.useState;
    var useEffect = react.useEffect;
    var useCallback = react.useCallback;
    var useSyncExternalStore = react.useSyncExternalStore;

    // The client is one loader bundle. Keep translations together so each
    // entry is reviewed in both languages, then register DSH's flat maps.
    var namespace = "dsh-proxy-pro";
    var copy = {
      title: ["代理配置", "Proxy settings"],
      proxy: ["代理", "Proxy"],
      headerOn: ["代理 · 开 · {mode}", "Proxy · On · {mode}"],
      headerOff: ["代理 · 关", "Proxy · Off"],
      turnOff: ["代理开关已开启，点击关闭", "Proxy switch is on. Click to turn off."],
      turnOn: ["代理已关闭，点击开启", "Proxy is off. Click to turn on."],
      lastError: ["最近一次保存失败：{error}", "Last save failed: {error}"],
      enable: ["启用代理", "Enable proxy"],
      loading: ["代理设置加载中…", "Loading proxy settings…"],
      unavailable: ["宿主未提供配置接口（/dsh-proxy-pro/api/config）。请确认插件已完整安装并重启 DSH。", "The host configuration API (/dsh-proxy-pro/api/config) is unavailable. Check the plugin installation and restart DSH."],
      applying: ["正在应用代理设置…", "Applying proxy settings…"],
      saving: ["正在保存设置…", "Saving settings…"],
      off: ["代理未启用", "Proxy is off"],
      rulesActive: ["规则已生效 · 默认直连", "Rules active · Direct by default"],
      active: ["代理生效中 · {url}", "Proxy active · {url}"],
      inactive: ["代理未生效", "Proxy inactive"],
      pending: ["代理状态待确认", "Checking proxy status…"],
      noProxy: ["未检测到可用代理。", "No usable proxy detected."],
      invalidCustom: ["请填写有效的自定义代理地址。", "Enter a valid custom proxy address."],
      invalidRules: ["代理清单中有无效规则，请修改后重新应用。", "Fix invalid entries in the proxy list and apply again."],
      systemOff: ["Windows 系统代理未开启或地址不可用。", "The Windows proxy is off or its address is unavailable."],
      installFailed: ["应用代理策略失败，请检查地址和宿主日志。", "Could not apply the proxy policy. Check the address and DSH logs."],
      rulesEmpty: ["清单为空，所有地址直连。", "The list is empty. All connections go direct."],
      usingCustom: ["使用自定义代理", "Using a custom proxy"],
      usingSystem: ["跟随 Windows 系统代理（自动刷新）", "Following the Windows proxy automatically"],
      statusFailed: ["无法读取宿主状态（{error}）。", "Could not read the host status ({error})."],
      noStatus: ["状态接口不可用", "Status API unavailable"],
      saveFailed: ["配置写入失败", "Could not save settings"],
      saveRetry: ["宿主未能保存配置，请重试。", "The host could not save the settings. Try again."],
      ownerOnly: ["请使用有效的所有者身份访问代理配置。", "Sign in as the owner to access proxy settings."],
      invalidMode: ["请选择系统代理、自定义地址或简单规则代理。", "Choose System proxy, Custom address or Simple rules."],
      invalidSource: ["规则的代理来源应为系统代理或自定义地址。", "Choose the system proxy or a custom address for the rules."],
      invalidAddress: ["请填写有效的 HTTP 或 HTTPS 代理地址。", "Enter a valid HTTP or HTTPS proxy address."],
      missingUpstream: ["请填写规则要使用的自定义代理地址。", "Enter a custom proxy address for the rules."],
      rulesTooLong: ["请用不超过 16384 个字符的文本填写代理清单。", "Enter a proxy list of up to 16,384 characters."],
      invalidRule: ["代理清单第 {index} 项无效。请填写域名、*.example.com、IP 或主机加端口，不含协议或路径。", "Invalid proxy list entry {index}. Use a domain, *.example.com or an IP address with an optional port. Omit the protocol and path."],
      bodyTooLarge: ["请求内容过长，请缩短后重试。", "The request is too large. Shorten the input and try again."],
      noSettings: ["设置服务不可用，请在宿主配置中修改代理。", "The settings service is unavailable. Edit the host configuration instead."],
      mode: ["代理模式", "Proxy mode"],
      system: ["系统代理", "System proxy"],
      custom: ["自定义地址", "Custom address"],
      rules: ["简单规则代理", "Simple rules"],
      shortSystem: ["系统", "System"],
      shortCustom: ["自定义", "Custom"],
      shortRules: ["规则", "Rules"],
      systemTip: ["跟随 Windows 系统代理", "Follow the Windows system proxy"],
      customTip: ["使用下方自定义地址", "Use the custom address below"],
      rulesTip: ["仅清单内的地址走代理", "Use the proxy only for hosts in the list"],
      rulesHint: ["仅清单内的地址走代理，其余直连。修改后点“应用配置”。", "Only listed hosts use the proxy. All others connect directly. Click Apply to save changes."],
      modeHint: ["切换模式后点“应用配置”。上方开关只控制已应用的代理。", "Click Apply after choosing a mode. The switch above uses the last saved settings."],
      source: ["代理来源", "Upstream proxy"],
      windows: ["系统代理（Windows）", "Windows system proxy"],
      customProxy: ["自定义代理", "Custom proxy"],
      customUrl: ["自定义代理地址", "Custom proxy address"],
      addressHint: ["支持 HTTP、HTTPS 或主机名加端口。", "Use an HTTP or HTTPS URL, or host:port."],
      addressError: ["请输入有效地址，例如 http://127.0.0.1:7890。", "Enter a valid address, such as http://127.0.0.1:7890."],
      list: ["代理清单", "Proxy list"],
      listHint: ["每行一条或用逗号分隔。域名和 IP 精确匹配，可加端口。*.example.com 仅匹配子域名。留空全部直连。", "Separate entries with commas or new lines. Domains and IPs match exactly, with an optional port. *.example.com matches subdomains only. Leave empty to connect directly to all hosts."],
      bypass: ["直连名单（NO_PROXY）", "Bypass list (NO_PROXY)"],
      bypassFirst: ["直连名单优先。", "The bypass list takes precedence."],
      bypassHint: ["用逗号分隔，localhost / 127.0.0.1 / ::1 始终直连。", "Separate hosts with commas. localhost, 127.0.0.1 and ::1 always connect directly."],
      effective: ["当前生效：{list}", "Active list: {list}"],
      merged: ["当前生效（含 Windows 系统 ProxyOverride 并入）：{list}", "Active list including Windows ProxyOverride: {list}"],
      readOnly: ["此配置只读", "Read-only settings"],
      savingDraft: ["正在保存…", "Saving…"],
      dirty: ["有未应用的更改", "Unapplied changes"],
      revert: ["还原", "Revert"],
      apply: ["应用配置", "Apply"],
      diagnostics: ["路由诊断", "Route diagnostics"],
      testing: ["测试中…", "Testing…"],
      test: ["测试路由", "Test route"],
      diagDirty: ["请先应用或还原配置，再测试路由。", "Apply or revert your changes before testing."],
      diagRules: ["仅测试实际选中的线路，并显示命中的规则。", "Test only the selected route and show the matching rule."],
      diagDual: ["同时测试代理与直连两条通道，帮助判断是否将域名加入 NO_PROXY。", "Compare the proxy and direct routes to decide whether to add this host to NO_PROXY."],
      noDiagnostic: ["诊断接口不可用", "The diagnostics API is unavailable"],
      diagnosticError: ["诊断失败：{error}", "Route test failed: {error}"],
      notTested: ["未测试", "Not tested"],
      noRules: ["规则未生效，未发送请求。请检查代理来源和设置。", "Rules are inactive. No request was sent. Check the upstream proxy and settings."],
      matchedRule: ["代理 · 命中 {rule}", "Proxy · Matched {rule}"],
      disabledRoute: ["直连 · 代理未启用", "Direct · Proxy is off"],
      bypassedRoute: ["直连 · 直连名单优先", "Direct · Bypass list takes precedence"],
      unmatchedRoute: ["直连 · 未命中代理清单", "Direct · No matching proxy rule"],
      viaProxy: ["走代理", "Via proxy"],
      direct: ["直连", "Direct"],
      unknown: ["未知", "Unknown"],
      invalidUrl: ["URL 无效", "Invalid URL"],
      invalidTarget: ["请输入完整的 HTTP 或 HTTPS 网址，例如 https://github.com/foo/bar。", "Enter a complete HTTP or HTTPS URL, such as https://github.com/foo/bar."],
      policy: ["策略判定：{route}", "Selected route: {route}"],
      bypassed: ["（NO_PROXY 命中）", " (NO_PROXY match)"],
      statusCodes: ["状态码：走代理 {proxy} · 直连 {direct}", "HTTP status: proxy {proxy} · direct {direct}"],
      reachable: ["链路通 · {result}", "Connected · {result}"],
      blocked: ["链路不通 · {result}", "Connection failed · {result}"],
      recommendation: ["推荐：{result}", "Recommendation: {result}"],
      why: ["可能原因：{reason}", "Possible cause: {reason}"],
      fix: ["建议：{action}", "Next step: {action}"],
      retryProxy: ["代理复测：{note}", "Proxy retest: {note}"],
      retryDirect: ["直连复测：{note}", "Direct retest: {note}"],
      retryFailed: ["HEAD 返回 {head}，GET 复测失败。", "HEAD returned {head}. The GET retest failed."],
      retrySame: ["HEAD 与 GET 均返回 {head}。", "HEAD and GET both returned {head}."],
      retryChanged: ["HEAD 返回 {head}，GET 返回 {get}，以 GET 为准。", "HEAD returned {head}. Using the GET result ({get})."],
      authHint: ["请检查代理凭据和认证方式。若代理使用 NTLM，可先通过浏览器或 `curl -x {url} -I https://github.com` 确认认证是否有效，再重试。", "Check the proxy credentials and authentication method. For NTLM, verify access in a browser or with `curl -x {url} -I https://github.com` and try again."],
      httpOk: ["目标正常响应", "Target responded normally"],
      http401: ["目标存活（需要凭证）", "Target available, credentials required"],
      http403: ["目标拒绝了请求", "Target denied the request"],
      http404: ["路径不存在", "Path not found"],
      httpMethod: ["端点不支持 HEAD", "This endpoint does not support HEAD"],
      http407: ["代理要求认证", "Proxy authentication required"],
      http429: ["被限流", "Rate limit reached"],
      http502: ["网关错误", "Bad gateway"],
      http503: ["服务不可用", "Service unavailable"],
      http504: ["网关或上游超时", "Gateway or upstream timeout"],
      httpServer: ["代理、网关或目标服务报错", "Proxy, gateway or target server error"],
      httpRejected: ["请求被拒绝", "Request rejected"],
      dns: ["DNS 解析失败（{code}）", "DNS lookup failed ({code})"],
      refused: ["连接被拒绝（{code}）", "Connection refused ({code})"],
      unreachable: ["网络不可达（{code}）", "Network unreachable ({code})"],
      timeout: ["超时前无应答（{code}）", "Connection timed out ({code})"],
      reset: ["连接被重置（{code}）", "Connection reset ({code})"],
      dispatcher: ["undici 副本混用，dispatcher 被拒绝（{code}）", "Mismatched undici copies rejected the dispatcher ({code})"],
      failed: ["连接失败", "Connection failed"],
      badProxy: ["没有可用的代理地址", "No usable proxy address"],
      noUndici: ["诊断通道不可用（未能加载 undici）", "Test route unavailable (could not load undici)"],
      checkUpstream: ["请检查上游代理地址和代理日志。", "Check the upstream proxy address and proxy logs."],
      checkNetwork: ["请检查域名与本机网络。如果目标需要代理，请核对代理清单和直连名单。", "Check the hostname and local network. If you need a proxy for this host, review both lists."],
      checkAddress: ["请检查代理开关、代理来源和地址。", "Check the proxy switch, upstream and address."],
      checkKey: ["实际调用时请提供有效的密钥或请求头。", "Include a valid key or the required headers in your actual request."],
      checkAccess: ["请检查密钥权限、IP 白名单和客户端标识限制。", "Check API key permissions, allowed IPs and user agent restrictions."],
      checkEndpoint: ["请使用实际调用的完整端点复测，例如 /models 或 /chat/completions。", "Retest the full endpoint you use, such as /models or /chat/completions."],
      checkAuth: ["检查代理凭据和认证方式，用 curl 或浏览器通过同一代理复测。", "Check the proxy credentials and authentication method. Retest through the same proxy with curl or a browser."],
      checkRate: ["稍后重试或降低请求频率。", "Try again later or send fewer requests."],
      checkRequest: ["检查实际调用的方法、路径和请求头。", "Check the method, path and headers of your actual request."],
      checkVersion: ["更新插件并重启 DSH。若问题仍然存在，请反馈插件版本和错误信息。", "Update the plugin and restart DSH. If the error persists, report the plugin version and error."],
      bothOk: ["代理与直连均通", "Both routes work"],
      bothOkWhy: ["两条通道都拿到了正常应答，目标可用。", "The target responded normally on both routes."],
      bothOkFix: ["保持当前策略即可，无需改 NO_PROXY。", "Keep the current policy and NO_PROXY list."],
      proxyOnly: ["只有走代理能通", "Only the proxy works"],
      proxyOnlyWhy: ["直连失败（{direct}），走代理正常。", "The direct request failed ({direct}). The proxy worked."],
      proxyOnlyFix: ["确认该域名不在 NO_PROXY 直连名单里，保持代理开启。", "Keep the proxy on and remove this host from NO_PROXY if present."],
      proxyReached: ["只有走代理可达，目标返回异常", "Only the proxy reaches the target, which returned an error"],
      proxyReachedWhy: ["直连失败（{direct}），走代理收到 {proxy}。", "Direct failed ({direct}). The proxy returned {proxy}."],
      proxyReachedFix: ["请用实际调用的端点复测，并确认域名不在 NO_PROXY 中。", "Retest your actual endpoint and make sure the host is not in NO_PROXY."],
      directAuth: ["直连可达，代理需认证", "Direct access available, proxy authentication required"],
      directAuthWhy: ["代理要求认证，直连收到 {direct}。", "The proxy requires authentication. Direct result: {direct}."],
      directAuthFix: ["可将该域名加入 NO_PROXY 直连名单以绕过代理认证。", "Add the host to NO_PROXY to connect directly without proxy authentication."],
      directServer: ["直连可通，代理通道返回错误", "Direct access works, proxy route returned an error"],
      directServerWhy: ["走代理收到 {proxy}。代理、上游网关或目标服务均可能返回该错误。", "The proxy route returned {proxy}. The error could come from the proxy, upstream gateway or target."],
      directServerFix: ["核对代理日志中的上游请求和证书错误，并用相同地址复测。", "Check the proxy logs for upstream and certificate errors, then retest the same address."],
      directRejected: ["直连可通，代理侧被目标拒绝", "Direct access works, target rejected the proxied request"],
      directRejectedWhy: ["代理已到达目标，但收到 {proxy}。直连正常。", "The proxy reached the target but received {proxy}. Direct access worked."],
      directRejectedFix: ["可将该域名加入 NO_PROXY。若必须走代理，请检查密钥、客户端标识和权限。", "Add this host to NO_PROXY. If a proxy is required, check the key, user agent and permissions."],
      directOnly: ["只有直连能通", "Only direct access works"],
      directOnlyWhy: ["直连正常，代理通道失败（{proxy}）。", "Direct access worked. The proxy route failed ({proxy})."],
      directOnlyFix: ["先重试，再检查代理设置和策略。若确认代理策略拦截，可将该域名加入 NO_PROXY。", "Retry, then check the proxy settings and policy. If the proxy blocks this host, consider adding it to NO_PROXY."],
      directReached: ["只有直连可达，目标返回异常", "Only direct access reaches the target, which returned an error"],
      directReachedFix: ["建议将该域名加入 NO_PROXY，并检查实际调用的端点。", "Consider adding this host to NO_PROXY and check the actual endpoint."],
      bothReached: ["双链路通，目标应答异常", "Both routes connected, but the target returned errors"],
      bothReachedFix: ["请用实际端点复测，例如 /models 或 /chat/completions，并检查 API 密钥。", "Test the actual endpoint, such as /models or /chat/completions, and check the API key."],
      bothFailed: ["代理与直连均失败", "Both routes failed"],
      bothResults: ["代理：{proxy}。直连：{direct}。", "Proxy: {proxy}. Direct: {direct}."],
      checkLogs: ["检查代理日志中的上游连接、TLS 证书错误和目标服务状态，再分别复测。", "Check the proxy logs for upstream connection or TLS certificate errors, verify the target service and retry."],
      checkBoth: ["检查网络以及代理地址和端口，分别确认两条通道的失败原因。", "Check your network, proxy address and port. Investigate each route separately."],
      tools: ["模型可从系统提示中获知代理状态，也可用 proxy_status、proxy_set、proxy_test 和 proxy_config 查询、测试或修改代理。", "The system prompt includes the current proxy status. The model can use proxy_status, proxy_set, proxy_test and proxy_config to inspect, test or change the proxy."],
    };
    var zh = Object.fromEntries(Object.entries(copy).map(([key, pair]) => [key, pair[0]]));
    var en = Object.fromEntries(Object.entries(copy).map(([key, pair]) => [key, pair[1]]));

    // Standalone clients without DSH's locale service keep the original language.
    function fallback(key, params) {
      return (zh[key] || key).replace(/\{(\w+)\}/g, (match, name) => params?.[name] ?? match);
    }
    function useTranslation({ locale, t }) {
      var subscribe = useCallback(fn => locale ? locale.subscribe(fn) : () => {}, [locale]);
      var snapshot = useCallback(() => locale?.getSnapshot(), [locale]);
      useSyncExternalStore(subscribe, snapshot);
      return t || fallback;
    }

    var cssId = "dsh-proxy-pro/client";
    var css = [
      ".dsxprx{display:flex;flex-direction:column;gap:16px;min-width:0;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary)}",
      ".dsxprx-status{display:flex;align-items:center;gap:10px;min-height:42px;padding:12px 14px;border-radius:12px;background:var(--dsw-specific-tip);overflow-wrap:anywhere}",
      ".dsxprx-status[data-pending=true] .dsxprx-dot,.dsxprx-hdr[data-pending=true] .dsxprx-dot{background:var(--dsw-alias-label-tertiary)}",
      ".dsxprx-dot{flex:none;width:10px;height:10px;border-radius:50%;background:var(--dsw-alias-state-error-primary)}",
      ".dsxprx-status[data-active=true] .dsxprx-dot{background:var(--dsw-alias-state-success-primary)}",
      ".dsxprx-status[data-enabled=false] .dsxprx-dot{background:var(--dsw-alias-label-tertiary)}",
      ".dsxprx-statusbody{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}",
      ".dsxprx-statusline{font-size:13px;font-weight:600;line-height:18px;color:var(--dsw-alias-label-primary)}",
      ".dsxprx-subline{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}",
      ".dsxprx-switchwrap{flex:none;display:flex;align-items:center;gap:6px;cursor:pointer}",
      ".dsxprx-switch{position:relative;width:36px;height:20px;border-radius:999px;background:var(--dsw-alias-border-selected);transition:background .15s ease;flex:none}",
      ".dsxprx-switch[data-on=true]{background:#4d6bfe}",
      ".dsxprx-switch::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .15s ease}",
      ".dsxprx-switch[data-on=true]::after{transform:translateX(16px)}",
      ".dsxprx-switchwrap input{position:absolute;opacity:0;width:0;height:0}",
      ".dsxprx-switchwrap[data-disabled=true]{opacity:.5;cursor:not-allowed}",
      ".dsxprx-switch-sm{width:30px;height:17px}",
      ".dsxprx-switch-sm::after{width:13px;height:13px;top:2px;left:2px}",
      ".dsxprx-switch-sm[data-on=true]::after{transform:translateX(13px)}",
      ".dsxprx-field{display:flex;flex-direction:column;gap:7px}",
      ".dsxprx-field>label,.dsxprx-diag>label{font-size:14px;font-weight:500}",
      ".dsxprx-field input[type=text],.dsxprx-field textarea,.dsxprx-field select{box-sizing:border-box;min-width:0;width:100%;padding:9px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-specific-input-major);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px}",
      ".dsxprx-field textarea{resize:vertical;min-height:86px;line-height:1.55;font-family:ui-monospace,Consolas,monospace}",
      ".dsxprx-field textarea:focus-visible,.dsxprx-field select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}",
      ".dsxprx-upstream{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))}",
      ".dsxprx-upstream .dsxprx-field{min-width:0}",
      ".dsxprx-field input:disabled{opacity:.5}",
      ".dsxprx-hint{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}",
      ".dsxprx-radios{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}",
      ".dsxprx-radio{display:flex;justify-content:center;align-items:center;padding:9px 2px;text-align:center;border:1px solid transparent;border-radius:10px;font-size:13px;line-height:18px;cursor:pointer;color:var(--dsw-alias-label-secondary);background:var(--dsw-specific-selector)}",
      "@media(max-width:480px){.dsxprx-radio{font-size:12px}.dsxprx-radios{gap:4px}}",
      ".dsxprx-radio[data-on=true]{background:var(--dsw-alias-appearance-selected-fill);border-color:var(--dsw-alias-appearance-selected-border);color:var(--dsw-alias-label-primary);font-weight:500}",
      ".dsxprx-radio:has(input:focus-visible),.dsxprx-switchwrap:has(input:focus-visible),.dsxprx input[type=text]:focus-visible,.dsxprx button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}",
      ".dsxprx-hint[data-invalid=true]{color:var(--dsw-alias-state-error-primary)}",
      ".dsxprx-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px}",
      ".dsxprx-actions .dsxprx-hint{margin-right:auto}",
      ".dsxprx-actions .dsxprx-diagbtn{padding:7px 15px;font-size:13px}",
      ".dsxprx-actions .dsxprx-apply{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);border-color:transparent}",
      ".dsxprx-actions .dsxprx-apply:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}",
      ".dsxprx-radio input{position:absolute;opacity:0;width:0;height:0}",
      ".dsxprx-diag{display:flex;flex-direction:column;gap:8px;padding-top:16px;border-top:1px solid var(--dsw-alias-border-l2)}",
      ".dsxprx-diagbar{display:flex;gap:8px;flex-wrap:wrap}",
      ".dsxprx-diagbar input[type=text]{flex:1 1 150px;min-width:0;box-sizing:border-box;padding:9px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-specific-input-major);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}",
      ".dsxprx-diagbtn{flex:none;padding:6px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-specific-tip);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer}",
      ".dsxprx-diagbtn:disabled{opacity:.5;cursor:not-allowed}",
      ".dsxprx-diagout{display:flex;flex-direction:column;gap:3px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-specific-tip);font-size:12px;line-height:17px;color:var(--dsw-alias-label-primary)}",
      ".dsxprx-diagwhy{font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary)}",
      ".dsxprx-diagfix{font-size:12px;line-height:17px;color:var(--dsw-alias-label-primary)}",
      ".dsxprx-diagnote{font-size:11px;line-height:16px;color:var(--dsw-alias-label-secondary)}",
      ".dsxprx-verdict{display:inline-flex;align-items:center;gap:6px;padding:2px 10px;border-radius:999px;font-weight:600;font-size:12px;line-height:18px}",
      ".dsxprx-verdict[data-tone=ok]{background:rgba(16,185,129,.12);color:var(--dsw-alias-state-success-primary,#10b981)}",
      ".dsxprx-verdict[data-tone=warn]{background:rgba(245,158,11,.14);color:#f59e0b}",
      ".dsxprx-verdict[data-tone=bad]{background:rgba(239,68,68,.12);color:var(--dsw-alias-state-error-primary,#ef4444)}",
      ".dsxprx-diagprobe{display:flex;align-items:center;gap:8px;flex-wrap:wrap}",
      ".dsxprx-diotag{flex:none;min-width:44px;font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary)}",
      ".dsxprx-verdictlarge{font-size:13px;font-weight:600;line-height:19px;color:var(--dsw-alias-label-primary)}",
      ".dsxprx-diagverdict{display:flex;flex-direction:column;gap:3px;padding:6px 0 2px;border-top:1px dashed var(--dsw-alias-border-l1)}",
      ".dsxprx-title{font-size:19px;font-weight:600;line-height:26px;color:var(--dsw-alias-label-primary)}",
      ".dsxprx-hdr{display:flex;align-items:center;gap:6px;max-width:180px;height:26px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:16px;cursor:pointer;white-space:nowrap;overflow:hidden}",
      ".dsxprx-hdr:hover{background:var(--dsw-alias-interactive-bg-hover)}",
      ".dsxprx-hdr .dsxprx-dot{width:8px;height:8px}",
      ".dsxprx-hdr[data-active=true]:not([data-pending=true]) .dsxprx-dot{background:var(--dsw-alias-state-success-primary)}",
      ".dsxprx-hdrlabel{min-width:0;overflow:hidden;text-overflow:ellipsis;font-weight:500}",
      ".dsxprx-hdr[data-active=false] .dsxprx-hdrlabel{color:var(--dsw-alias-label-secondary)}",
    ].join("");
    if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=\"" + cssId + "\"]") === null) {
      var tag = document.createElement("style");
      tag.dataset.plugin = "dsh-proxy-pro";
      tag.dataset.pluginCss = cssId;
      tag.textContent = css;
      document.head.appendChild(tag);
    }

    var API_BASE = "/dsh-proxy-pro/api";

    /** Same-origin JSON helper toward the host API; resolves null on failure. */
    function fetchJson(path, options) {
      return fetch(API_BASE + path, options)
        .then(function (res) {
          if (res.status === 401 || res.status === 403) return { ok: false, errorCode: "ownerOnly" };
          return res.json().catch(function () { return {}; });
        })
        .catch(function () { return null; });
    }

    // ---- host-backed configuration store (dsh >= 0.2) ------------------
    // The browser settings transport (`ctx.settingsScope`) was removed in dsh
    // 0.2 (LESSONS §33), so the capsule and the settings page read/write the
    // host's own /config API. The snapshot shape mirrors the old settings
    // scope (`{ status, value, writable }`), so the render code below is
    // unchanged; an older host simply has no /config route and the panel
    // reports itself unavailable instead of crashing.
    //
    // Both React roots close over ONE store per plugin activation. SettingsRoot
    // unmounts the inactive section, so draft and probe state must outlive the
    // panel, but never the current owner connection. No browser persistence.
    function emptyPanel() {
      return { draft: {}, submitting: false, diagUrl: "", probe: null, result: null };
    }

    function createProxyStore() {
      var listeners = [];
      var snapshot = { status: "loading", writable: false, saving: false, error: "", panel: emptyPanel(), configId: 0 };
      var scope = new AbortController();
      var disposed = false;
      var inflight = null;
      var revision = 0;
      var lastToggle = 0;
      var tail = Promise.resolve();

      // The host sends a flat configuration. Compare fields independently of
      // JSON key order and never copy a credential-bearing URL into a cache key.
      function sameConfig(a, b) {
        return a === b || !!(a && b && Object.keys(a).length === Object.keys(b).length
          && Object.keys(a).every(key => a[key] === b[key]));
      }
      function unchanged(a, b) {
        return a.status === b.status && a.writable === b.writable && a.error === b.error
          && a.errorCode === b.errorCode && a.errorIndex === b.errorIndex
          && a.saving === b.saving && a.requested === b.requested && a.applied === b.applied
          && a.panel === b.panel && sameConfig(a.value, b.value);
      }
      function emit(next) {
        if (disposed || unchanged(snapshot, next)) return;
        snapshot = { ...next, configId: snapshot.configId + Number(snapshot.value !== next.value) };
        listeners.slice().forEach(function (fn) {
          try { fn(); } catch (error) { console.error("[dsh-proxy-pro] listener failed:", error); }
        });
      }
      function reset(data) {
        scope.abort();
        scope = new AbortController();
        inflight = null;
        tail = Promise.resolve();
        ++revision;
        emit({ status: "unavailable", writable: false, saving: false, panel: emptyPanel(),
          error: data?.error || "", errorCode: data?.errorCode });
      }
      async function request(path, options) {
        if (disposed) return null;
        var owner = scope;
        var data = await fetchJson(path, { ...options, signal: owner.signal });
        if (owner !== scope) return null;
        if (data?.errorCode === "ownerOnly") reset(data);
        return data;
      }
      function refresh(verifyOwner) {
        if (disposed) return Promise.resolve();
        if (snapshot.saving && !verifyOwner) return tail;
        if (inflight !== null) return inflight;
        var owner = scope;
        var start = revision;
        var duringWrite = snapshot.saving;
        inflight = request("/config").then(function (data) {
          if (owner !== scope) return;
          inflight = null;
          if (revision !== start) return;
          if (!data?.ok || !data.config) {
            reset(data);
            return;
          }
          // A concurrent GET verifies access but cannot roll back a local write.
          if (duringWrite) return;
          var writable = data.writable !== false;
          var same = snapshot.status === "ready" && writable === snapshot.writable
            && sameConfig(data.config, snapshot.value);
          // A different saved configuration supersedes any draft or failure
          // derived from the previous one. Retain both on an unchanged remount.
          emit({ status: "ready", value: data.config, writable, saving: false,
            panel: same ? snapshot.panel : emptyPanel(), error: same ? snapshot.error : "",
            errorCode: same ? snapshot.errorCode : undefined, errorIndex: same ? snapshot.errorIndex : undefined });
        });
        return inflight;
      }

      // Only the switch is optimistic. Keep the confirmed config separate so a
      // late acknowledgement never erases a newer click or an edited form.
      function update(patch, submitted) {
        if (disposed || !snapshot.writable) return Promise.reject(new Error(en.noSettings));
        // Only toggles may queue. A click captured before React re-renders
        // must not submit an old form after the host replaces its settings.
        if (submitted && (snapshot.saving || submitted !== snapshot.panel.draft)) return Promise.resolve();
        var owner = scope;
        var ticket = ++revision;
        if (typeof patch.enabled === "boolean") lastToggle = ticket;
        emit({ ...snapshot, saving: true, requested: patch.enabled ?? snapshot.requested,
          panel: submitted ? { ...snapshot.panel, submitting: true } : snapshot.panel,
          error: "", errorCode: undefined, errorIndex: undefined });
        var result = tail.then(async function () {
          if (owner !== scope || !snapshot.writable) throw new Error(en.ownerOnly);
          var data = await request("/config", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(patch),
          });
          if (owner !== scope) throw new Error(en.ownerOnly);
          var panel = snapshot.panel;
          var pending = {
            saving: ticket !== revision,
            requested: ticket >= lastToggle ? undefined : snapshot.requested,
          };
          if (!data?.ok || !data.config) {
            // The write failed, but its field details may refer to an older draft.
            if (submitted && submitted !== panel.draft) data = null;
            var message = data?.error || en.saveRetry;
            emit({ ...snapshot, ...pending, panel: submitted ? { ...panel, submitting: false } : panel,
              error: message, errorIndex: data?.errorIndex,
              errorCode: data?.errorCode || (data?.error ? undefined : "saveRetry") });
            throw new Error(message);
          }
          if (submitted) {
            // Preserve edits made while saving, including in a remounted form.
            var draft = Object.fromEntries(Object.entries(panel.draft).filter(([key, value]) => value !== submitted[key]));
            panel = { ...panel, draft, submitting: false };
          }
          // A toggle response can also reveal changes made by another editor
          // while the settings section was closed. Never overlay that newer
          // configuration with a draft based on the old one.
          var external = Object.keys({ ...snapshot.value, ...data.config }).some(key =>
            !Object.hasOwn(patch, key) && snapshot.value[key] !== data.config[key]);
          if (external || data.writable === false) panel = emptyPanel();
          else if (submitted || !sameConfig(snapshot.value, data.config)) {
            panel = { ...panel, result: null, probe: null };
          }
          emit({ ...pending, status: "ready", value: data.config, applied: data.status,
            panel, writable: data.writable !== false, error: "" });
        });
        // A rejected request must not cancel subsequent user actions.
        tail = result.catch(function () {});
        return result;
      }
      function editDraft(draft) {
        emit({ ...snapshot, panel: { ...snapshot.panel, draft }, error: "", errorCode: undefined, errorIndex: undefined });
      }
      function setTarget(diagUrl) {
        emit({ ...snapshot, panel: { ...snapshot.panel, diagUrl } });
      }
      async function diagnose() {
        var panel = snapshot.panel;
        var target = panel.diagUrl.trim();
        if (!target || panel.probe || snapshot.saving || snapshot.status !== "ready") return;
        var probe = { target };
        emit({ ...snapshot, panel: { ...panel, probe, result: null } });
        var data = await request("/route?url=" + encodeURIComponent(target) + "&details=1");
        // A new policy, lost access or a newer test invalidates this request.
        if (snapshot.panel.probe !== probe) return;
        if (!data?.ok && !data?.error && !data?.errorCode) data = { errorCode: "noDiagnostic" };
        emit({ ...snapshot, panel: { ...snapshot.panel, probe: null, result: { target, data } } });
      }
      return {
        subscribe: function (fn) {
          listeners.push(fn);
          return function () {
            var index = listeners.indexOf(fn);
            if (index >= 0) listeners.splice(index, 1);
          };
        },
        getSnapshot: function () { return snapshot; },
        request,
        refresh: refresh,
        update: update,
        editDraft, setTarget, diagnose,
        changeConnection: function (connected) {
          reset();
          if (connected && listeners.length) refresh();
        },
        dispose: function () {
          listeners.length = 0;
          reset();
          disposed = true;
        },
        setEnabled: function (next) { return update({ enabled: next === true }); },
      };
    }

    /** Subscribe to the host-backed config store → `{ value, writable, ready }`.
     *  The subscribe/getSnapshot callbacks are identity-stable (`useCallback`)
     *  and the first load lives in an effect: calling `refresh()` from inside
     *  subscribe re-subscribed on every render and looped GET /config forever
     *  (review fix, LESSONS §40). */
    function useProxySettings(store, t) {
      var subscribe = useCallback(function (onChange) { return store.subscribe(onChange); }, [store]);
      var getSnapshot = useCallback(function () { return store.getSnapshot(); }, [store]);
      var snapshot = useSyncExternalStore(subscribe, getSnapshot);
      var ready = snapshot.status === "ready" && snapshot.value !== undefined;
      return {
        value: ready ? snapshot.value : undefined,
        configId: snapshot.configId,
        panel: snapshot.panel,
        enabled: snapshot.requested ?? snapshot.value?.enabled ?? false,
        saving: snapshot.saving,
        applied: snapshot.applied,
        writable: snapshot.writable === true && ready,
        ready: snapshot.status === "unavailable" ? false : snapshot.status === "ready",
        unavailable: snapshot.status === "unavailable",
        error: snapshot.errorCode ? t(snapshot.errorCode, { index: snapshot.errorIndex }) : snapshot.error || "",
      };
    }

    // ---- runtime facts (from /dsh-proxy-pro/api/status) ----
    /** Fetch the host status snapshot on mount and whenever `refreshKey`
     *  changes (config edits / mode switches). No timed polling: each pull
     *  makes the host re-read the system facts (pull-triggered refresh,
     *  idempotent — never reinstalls unless the proxy actually changed), so
     *  a viewer always sees fresh facts while the host's own 30s poll keeps
     *  following system-proxy changes unattended (§17). */
    function useStatusOnce(store, refreshKey) {
      var state = useState({ loading: true, status: null, error: "" });
      var setState = state[1];
      useEffect(function () {
        if (refreshKey === null) return;
        var alive = true;
        store.request("/status").then(function (data) {
          if (!alive) return;
          if (data === null || data.ok !== true) {
            setState({ key: refreshKey, loading: false, status: null, error: data?.error,
              errorCode: data?.errorCode || (data?.error ? undefined : "noStatus") });
            return;
          }
          setState({ key: refreshKey, loading: false, status: data.status, error: "" });
        });
        return function () { alive = false; };
      }, [store, refreshKey]);
      return state[0].key === refreshKey ? state[0] : { loading: true, status: null, error: "" };
    }

    function isProxyAddress(value) {
      if (!value?.trim()) return false;
      try {
        var raw = value.trim();
        var url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : "http://" + raw);
        return (url.protocol === "http:" || url.protocol === "https:") && !!url.hostname;
      } catch { return false; }
    }

    // ---- conversation header capsule button ----
    function ProxyHeaderButton(props) {
      var store = props.store;
      useEffect(function () { store.refresh(); }, [store]);
      var t = useTranslation(props);
      var settings = useProxySettings(store, t);
      var mode = settings.value?.mode || "system";
      var modeLabel = t(mode === "rules" ? "shortRules" : mode === "custom" ? "shortCustom" : "shortSystem");
      var active = settings.enabled && mode !== "none";
      function toggle() {
        if (settings.writable) store.setEnabled(!settings.enabled).catch(function () {});
      }
      var label = active ? t("headerOn", { mode: modeLabel }) : t("headerOff");
      var title = !settings.ready ? t(settings.unavailable ? "unavailable" : "loading")
        : !settings.writable ? t("readOnly") : t(active ? "turnOff" : "turnOn");
      if (settings.error) title += "\n" + (settings.ready ? t("lastError", { error: settings.error }) : settings.error);
      return react.createElement(
        "button",
        {
          type: "button",
          className: "dsxprx-hdr",
          "data-active": active ? "true" : "false",
          "data-proxy-toggle": true,
          "data-pending": settings.saving,
          onClick: toggle,
          disabled: !settings.writable,
          title: title,
          "aria-label": label + " · " + title,
          "aria-pressed": active,
        },
        react.createElement("span", { className: "dsxprx-dot" }),
        react.createElement("span", { className: "dsxprx-hdrlabel" }, label)
      );
    }

    // Keep the host verdict, status and badge tone authoritative. Translate
    // the structured result on every render, never parse returned prose or
    // repeat a network test just because the language changed.
    function describeProbe(t, probe, details = {}) {
      if (!probe) return { short: t("unknown"), tone: "warn" };
      var status = probe.status;
      var serverError = probe.kind === "gateway" || probe.kind === "server-error";
      var tone = probe.ok ? "ok" : serverError || probe.verdict === "degraded" ? "warn" : "bad";
      var note = details.head && t(!details.get ? "retryFailed" : details.head === details.get ? "retrySame" : "retryChanged", details);
      var short, fix;
      if (Number.isFinite(status)) {
        var http = {
          401: ["http401", "checkKey"], 403: ["http403", "checkAccess"],
          404: ["http404", "checkEndpoint"], 405: ["httpMethod", "checkEndpoint"],
          407: ["http407", "checkAuth"], 429: ["http429", "checkRate"],
          501: ["httpMethod", "checkEndpoint"], 502: ["http502"],
          503: ["http503"], 504: ["http504"],
        };
        var pair = http[status] || (probe.ok ? ["httpOk"] : serverError ? ["httpServer"] : ["httpRejected", "checkRequest"]);
        short = "HTTP " + status + " — " + t(pair[0]);
        fix = pair[1] && t(pair[1]);
      } else if (details.failure) {
        short = t(details.failure, { code: details.code });
        if (probe.kind === "dispatcher") fix = t("checkVersion");
      } else if (probe.kind === "auth") {
        short = t("http407");
        fix = t("checkAuth");
      } else if (probe.kind === "bad-proxy") {
        short = t("badProxy");
        fix = t("checkAddress");
      } else if (probe.kind === "unavailable") {
        short = t("noUndici");
        fix = t("checkVersion");
      } else {
        // Unclassified exceptions are the transport's own text.
        short = probe.kind === "other" && probe.short || t(probe.ok ? "httpOk" : "failed");
      }
      return { short, note, fix, tone, serverError };
    }

    function recommendation(t, diag, proxy, direct) {
      var key;
      switch (diag.verdict) {
        case "both-ok": key = "bothOk"; break;
        case "proxy-only": key = diag.proxy?.verdict === "degraded" ? "proxyReached" : "proxyOnly"; break;
        case "direct-only-auth": key = "directAuth"; break;
        case "direct-only":
          key = diag.direct?.verdict === "degraded" ? "directReached"
            : proxy.serverError ? "directServer"
            : diag.proxy?.verdict === "degraded" ? "directRejected" : "directOnly";
          break;
        case "both-reached": key = "bothReached"; break;
        case "both-bad": key = "bothFailed"; break;
        default: return { short: t("unknown") };
      }
      var reason = ["directReached", "bothReached", "bothFailed"].includes(key) ? "bothResults" : key + "Why";
      var fix = key === "bothFailed" ? (proxy.serverError || direct.serverError ? "checkLogs" : "checkBoth") : key + "Fix";
      return { short: t(key), why: t(reason, { proxy: proxy.short, direct: direct.short }), fix: t(fix) };
    }

    function renderDiagnostic(t, diag, enabled) {
      var h = react.createElement;
      if (diag.errorCode || diag.error) {
        return h("span", null, t("diagnosticError", { error: diag.errorCode ? t(diag.errorCode) : diag.error }));
      }
      if (diag.route === "invalid") {
        return [h("strong", { key: "invalid" }, t("invalidUrl")), h("span", { key: "fix" }, t("invalidTarget"))];
      }
      if (diag.channel === "policy" && diag.probe) {
        var single = describeProbe(t, diag.probe, diag.details?.probe);
        var unavailable = diag.route === "unknown";
        var route = unavailable ? t("notTested") : diag.rule ? t("matchedRule", { rule: diag.rule })
          : t(!enabled ? "disabledRoute" : diag.bypassed ? "bypassedRoute" : "unmatchedRoute");
        var fix = single.serverError || ["unreachable", "other"].includes(diag.probe.kind)
          ? t(diag.rule ? "checkUpstream" : "checkNetwork") : single.fix;
        return [
          h("strong", { key: "route", className: "dsxprx-statusline" }, route),
          h("span", { key: "probe" }, unavailable ? t("noRules") : single.short),
          single.note && h("span", { key: "note", className: "dsxprx-diagwhy" }, single.note),
          !unavailable && fix && h("span", { key: "fix", className: "dsxprx-diagwhy" }, fix),
        ];
      }
      var proxy = describeProbe(t, diag.proxy, diag.details?.proxy);
      var direct = describeProbe(t, diag.direct, diag.details?.direct);
      var advice = recommendation(t, diag, proxy, direct);
      function badge(name, probe, label) {
        var tone = diag[name]?.tone || probe.tone;
        return h("span", { key: name, className: "dsxprx-diagprobe" },
          h("span", { className: "dsxprx-diotag" }, t(label)),
          h("span", { className: "dsxprx-verdict", "data-tone": tone },
            t(tone === "bad" ? "blocked" : "reachable", { result: probe.short })));
      }
      var selected = diag.route === "DIRECT" ? t("direct")
        : diag.route?.startsWith("PROXIED ") ? t("viaProxy") + " " + diag.route.slice(8) : t("unknown");
      return [
        h("span", { key: "route" }, t("policy", { route: selected }) + (diag.bypassed ? t("bypassed") : "")),
        h("span", { key: "codes" }, t("statusCodes", { proxy: diag.proxy?.status || "—", direct: diag.direct?.status || "—" })),
        badge("proxyBadge", proxy, "viaProxy"),
        badge("directBadge", direct, "direct"),
        h("span", { key: "v", className: "dsxprx-diagverdict" },
          h("span", { className: "dsxprx-verdictlarge" }, t("recommendation", { result: advice.short })),
          advice.why && h("span", { className: "dsxprx-diagwhy" }, t("why", { reason: advice.why })),
          advice.fix && h("span", { className: "dsxprx-diagfix" }, t("fix", { action: advice.fix }))),
        proxy.note && h("span", { key: "np", className: "dsxprx-diagnote" }, t("retryProxy", { note: proxy.note })),
        direct.note && h("span", { key: "nd", className: "dsxprx-diagnote" }, t("retryDirect", { note: direct.note })),
        diag.hint && h("span", { key: "hint" }, diag.details?.example ? t("authHint", { url: diag.details.example }) : t("checkAuth")),
      ];
    }

    // Settings stay local until Apply. The separate enable switch and header
    // always operate on the last applied configuration, never a partial draft.
    function ProxyManagerPanel(props) {
      var store = props.store;
      var t = useTranslation(props);
      var settings = useProxySettings(store, t);
      var value = settings.value || { enabled: false, mode: "system", customUrl: "", noProxy: "" };
      var { draft, submitting, diagUrl, probe, result } = settings.panel;
      var form = { ...value, ...draft };
      var rules = form.mode === "rules";
      var ruleSource = form.ruleSource || "system";
      var custom = form.mode === "custom" || (rules && ruleSource === "custom");
      var dirty = form.mode !== value.mode || form.noProxy !== value.noProxy
        || (rules && (ruleSource !== (value.ruleSource || "system") || form.proxyRules !== value.proxyRules))
        || (custom && form.customUrl !== value.customUrl);
      var validUrl = !custom || isProxyAddress(form.customUrl);
      var valueKey = !props.verifying && settings.ready && !settings.saving && !settings.applied
        ? settings.configId
        : null;
      var runtime = useStatusOnce(store, valueKey);

      if (props.verifying || !settings.ready) {
        return react.createElement("div", { className: "dsxprx", "data-proxy-settings": true },
          react.createElement("p", { className: "dsxprx-hint" },
            !props.verifying && settings.unavailable ? settings.error || t("unavailable") : t("loading")));
      }
      var writable = settings.writable;
      var status = settings.saving ? null : settings.applied || runtime.status;
      var cfgActive = value.enabled === true && value.mode !== "none";
      var modeNow = value.mode || "system";
      var rulesNow = modeNow === "rules";
      var systemNow = modeNow === "system" || (rulesNow && value.ruleSource === "system");
      var active = cfgActive && status?.active === true && status.mode === modeNow;
      // Use only the redacted address reported by the host.
      var shownUrl = status?.url || "—";
      var statusLine = settings.saving ? t(settings.enabled ? "applying" : "saving")
        : !cfgActive ? t("off")
        : active && rulesNow ? t("rulesActive")
        : active ? t("active", { url: shownUrl })
        : t(status ? "inactive" : "pending");
      var subLine = "";
      if (cfgActive && !settings.saving) {
        if (status && !active) {
          var reasons = {
            "invalid-custom-url": "invalidCustom",
            "invalid-rules": "invalidRules",
            "system-proxy-off": "systemOff",
            "install-failed": "installFailed",
            "disabled": "off",
            "mode-none": "off",
            "unknown": "noProxy"
          };
          subLine = t(reasons[status.reason] || "noProxy");
        } else if (rulesNow && active) {
          subLine = (status.proxyRules || "").trim() ? t(systemNow ? "system" : "customProxy") + " · " + shownUrl : t("rulesEmpty");
        } else if (modeNow === "custom" && active) {
          subLine = t("usingCustom");
        } else if (active) {
          subLine = t("usingSystem");
        } else if (runtime.error || runtime.errorCode) {
          subLine = t("statusFailed", { error: runtime.errorCode ? t(runtime.errorCode) : runtime.error });
        }
      }
      var effectiveNoProxy = status?.noProxy ?? settings.applied?.noProxy ?? (value.noProxy || "").trim();
      // "含系统 ProxyOverride 并入" only makes sense in system mode with the
      // proxy ACTUALLY active: custom mode keeps its own list and a disabled/
      // unmatched state returns only the always-local entries — comparing raw
      // strings alone mislabeled those as a system merge (review fix, 2026-09-17).
      var systemMerged = systemNow
        && status !== null && status !== undefined && status.active === true && status.noProxy
        && status.noProxy !== (value.noProxy || "").trim();

      function change(field, next) {
        store.editDraft({ ...draft, [field]: next });
      }
      var canApply = writable && !settings.saving && dirty && validUrl;
      function applyDraft() {
        if (!canApply) return;
        var patch = { noProxy: (form.noProxy || "").trim() };
        if (form.mode === "system" || form.mode === "custom" || rules) patch.mode = form.mode;
        if (rules) {
          patch.ruleSource = ruleSource;
          patch.proxyRules = (form.proxyRules || "").trim();
        }
        if (custom) patch.customUrl = form.customUrl.trim();
        store.update(patch, draft).catch(function () { /* The store exposes the error. */ });
      }
      function runDiag() {
        if (!dirty) void store.diagnose();
      }
      var diag = !dirty && result?.target === diagUrl.trim() ? result.data : null;

      return react.createElement("div", { className: "dsxprx", "data-proxy-settings": true },

        // --- title: 代理配置 ---
        react.createElement("div", { className: "dsxprx-title" }, t("title")),

        // --- status line first, with a compact enable switch on its right ---
        react.createElement("div", { className: "dsxprx-status", "data-active": active ? "true" : "false", "data-pending": settings.saving, "data-enabled": settings.enabled, role: "status" },
          react.createElement("span", { className: "dsxprx-dot" }),
          react.createElement("div", { className: "dsxprx-statusbody" },
            react.createElement("span", { className: "dsxprx-statusline" }, statusLine),
            subLine ? react.createElement("span", { className: "dsxprx-subline" }, subLine) : null),
          react.createElement("label", { className: "dsxprx-switchwrap", "data-disabled": writable ? undefined : "true", title: t("enable") },
            react.createElement("span", { className: "dsxprx-switch dsxprx-switch-sm", "data-on": settings.enabled ? "true" : "false" }),
            react.createElement("input", {
              type: "checkbox",
              checked: settings.enabled, "aria-label": t("enable"),
              disabled: !writable,
              onChange: function (event) { store.setEnabled(event.target.checked).catch(function () {}); },
            }))
        ),

        // --- last write failure (never fail silently: LESSONS §36) ---
        settings.error
          ? react.createElement("div", { className: "dsxprx-status", "data-active": "false", "data-proxy-error": true, role: "alert" },
              react.createElement("span", { className: "dsxprx-dot" }),
              react.createElement("div", { className: "dsxprx-statusbody" },
                react.createElement("span", { className: "dsxprx-statusline" }, t("saveFailed")),
                react.createElement("span", { className: "dsxprx-subline" }, settings.error)))
          : null,

        // --- mode ---
        react.createElement("div", { className: "dsxprx-field" },
          react.createElement("label", { id: "dsxprx-mode" }, t("mode")),
          react.createElement("div", { className: "dsxprx-radios", role: "radiogroup", "aria-labelledby": "dsxprx-mode" },
            ["system", "custom", "rules"].map(function (modeValue) {
              var on = form.mode === modeValue;
              return react.createElement("label", { key: modeValue, className: "dsxprx-radio", "data-on": on ? "true" : "false", title: t(modeValue + "Tip") },
                react.createElement("input", {
                  type: "radio",
                  name: "dsxprx-mode", value: modeValue,
                  checked: on,
                  disabled: !writable,
                  onChange: function () { change("mode", modeValue); },
                }),
                t(modeValue));
            })
          ),
          react.createElement("span", { className: "dsxprx-hint" }, t(rules ? "rulesHint" : "modeHint"))
        ),

        // --- upstream ---
        rules || custom ? react.createElement("div", { className: "dsxprx-upstream" },
        rules ? react.createElement("div", { className: "dsxprx-field" },
          react.createElement("label", { htmlFor: "dsxprx-source" }, t("source")),
          react.createElement("select", {
            id: "dsxprx-source", value: ruleSource, disabled: !writable,
            onChange: function (event) { change("ruleSource", event.target.value); },
          }, react.createElement("option", { value: "system" }, t("windows")),
            react.createElement("option", { value: "custom" }, t("custom")))
        ) : null,
        custom
          ? react.createElement("div", { className: "dsxprx-field" },
            react.createElement("label", { htmlFor: "dsxprx-url" }, t("customUrl")),
            react.createElement("input", {
              type: "text", id: "dsxprx-url", value: form.customUrl || "", "aria-invalid": !validUrl, "aria-describedby": "dsxprx-url-hint",
              disabled: !writable,
              placeholder: "http://127.0.0.1:7890",
              onChange: function (event) { change("customUrl", event.target.value); },
            }),
            react.createElement("span", { className: "dsxprx-hint", id: "dsxprx-url-hint", "data-invalid": !validUrl }, t(validUrl ? "addressHint" : "addressError"))
          )
          : null) : null,

        rules ? react.createElement("div", { className: "dsxprx-field" },
          react.createElement("label", { htmlFor: "dsxprx-rules" }, t("list")),
          react.createElement("textarea", {
            id: "dsxprx-rules", rows: 4, value: form.proxyRules || "", spellCheck: false,
            disabled: !writable, "aria-describedby": "dsxprx-rules-hint",
            placeholder: "github.com\n*.githubusercontent.com\napi.example.com:443",
            onChange: function (event) { change("proxyRules", event.target.value); },
          }),
          react.createElement("span", { className: "dsxprx-hint", id: "dsxprx-rules-hint" }, t("listHint"))
        ) : null,

        // --- no_proxy ---
        react.createElement("div", { className: "dsxprx-field" },
          react.createElement("label", { htmlFor: "dsxprx-noproxy" }, t("bypass")),
          react.createElement("input", {
            type: "text", id: "dsxprx-noproxy", value: form.noProxy || "", "aria-describedby": "dsxprx-bypass-hint",
            disabled: !writable,
            placeholder: "localhost,127.0.0.1,::1",
            onChange: function (event) { change("noProxy", event.target.value); },
          }),
          react.createElement("span", { className: "dsxprx-hint", id: "dsxprx-bypass-hint" }, (rules ? t("bypassFirst") + " " : "") + t("bypassHint")),
          effectiveNoProxy
            ? react.createElement("span", { className: "dsxprx-subline" },
              t(systemMerged ? "merged" : "effective", { list: effectiveNoProxy }))
            : null
        ),

        react.createElement("div", { className: "dsxprx-actions" },
          react.createElement("span", { className: "dsxprx-hint", role: "status" },
            !writable ? t("readOnly") : submitting ? t("savingDraft") : dirty ? t("dirty") : ""),
          react.createElement("button", { type: "button", className: "dsxprx-diagbtn", disabled: !dirty || submitting,
            onClick: function () { store.editDraft({}); } }, t("revert")),
          react.createElement("button", { type: "button", className: "dsxprx-diagbtn dsxprx-apply",
            disabled: !canApply, onClick: applyDraft }, t("apply"))
        ),

        // --- diagnostics ---
        react.createElement("div", { className: "dsxprx-diag" },
          react.createElement("label", { htmlFor: "dsxprx-diagurl" }, t("diagnostics")),
          react.createElement("div", { className: "dsxprx-diagbar" },
            react.createElement("input", {
              id: "dsxprx-diagurl", "aria-describedby": "dsxprx-diag-hint",
              type: "text",
              value: diagUrl,
              placeholder: "https://github.com/foo/bar",
              onChange: function (event) { store.setTarget(event.target.value); },
              onKeyDown: function (event) { if (event.key === "Enter") runDiag(); },
            }),
            react.createElement("button", { type: "button", className: "dsxprx-diagbtn", onClick: runDiag, disabled: !!probe || dirty || settings.saving || !diagUrl.trim() }, t(probe ? "testing" : "test"))
          ),
          react.createElement("span", { className: "dsxprx-hint", id: "dsxprx-diag-hint" }, t(dirty ? "diagDirty" : rulesNow ? "diagRules" : "diagDual")),
          diag !== null
            ? react.createElement("div", { className: "dsxprx-diagout", role: "status" }, renderDiagnostic(t, diag, value.enabled))
            : null
        ),

        react.createElement("span", { className: "dsxprx-hint" }, t("tools"))
      );
    }

    /**
     * Browser plugin body: create the host-backed config store, then register
     * the conversation header button and the 代理配置 settings section.
     * @param ctx - client cordis context.
     */
    function apply(ctx) {
      var store = createProxyStore();
      ctx.effect(function () {
        var generations = ctx.connection?.generation;
        var current = generations?.getSnapshot()?.id;
        var stop = generations?.subscribe(function () {
          var next = generations.getSnapshot()?.id;
          if (current === next) return;
          current = next;
          store.changeConnection(next !== undefined);
        });
        return function () { stop?.(); store.dispose(); };
      }, "dsh-proxy-pro: connection scope");
      var locale = ctx.locale;
      if (locale) ctx.effect(() => locale.register(namespace, { zh, en }), "dsh-proxy-pro: dictionaries");
      var t = locale ? locale.bind(namespace) : fallback;
      ctx.slots.inject("settings.section", function () {
        return ctx.slots.register({
          name: "settings.section",
          id: "dsh-proxy-pro",
          order: 20,
          label: () => t("title"),
        }, function Section() {
          // Do not paint cached credentials while the remounted section is
          // waiting for an authenticated read of the current configuration.
          var [verifying, setVerifying] = useState(true);
          useEffect(function () {
            var mounted = true;
            store.refresh(true).then(function () { if (mounted) setVerifying(false); });
            return function () { mounted = false; };
          }, [store]);
          return react.createElement(ProxyManagerPanel, { store, locale, t, verifying });
        });
      });
      ctx.slots.inject("conversation.session.header.utilities", function () {
        return ctx.slots.register({
          name: "conversation.session.header.utilities",
          id: "dsh-proxy-pro",
          order: 10,
          label: () => t("proxy"),
        }, function Header() {
          return react.createElement(ProxyHeaderButton, { store, locale, t });
        });
      });
    }

    exports.name = "dsh-proxy-pro-ui";
    exports.apply = apply;
    // Cordis service names the browser loader must wait for — NOT package
    // names (those belong in package.json's dsh.client.inject). Writing
    // package names here keeps the plugin permanently pending and blocks
    // web boot (see docs/LESSONS.md §6). `settingsScope` was one of these
    // until dsh 0.2 removed that service; requiring it now would keep the
    // whole client half permanently pending (LESSONS §33).
    exports.inject = [
      "connection",
      "locale",
      "slots",
    ];
    return module.exports;
  },
});
