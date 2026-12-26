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

    var cssId = "dsh-proxy-pro/client";
    var css = [
      ".dsxprx{display:flex;flex-direction:column;gap:16px;min-width:0;color:var(--dsw-alias-label-primary)}",
      ".dsxprx-status{display:flex;align-items:center;gap:10px;min-height:42px;padding:12px 14px;border-radius:12px;background:var(--dsw-specific-tip);overflow-wrap:anywhere}",
      ".dsxprx-status[data-pending=true] .dsxprx-dot,.dsxprx-hdr[data-pending=true] .dsxprx-dot{background:var(--dsw-alias-label-tertiary)}",
      ".dsxprx-dot{flex:none;width:10px;height:10px;border-radius:50%;background:var(--dsw-alias-state-error-primary)}",
      ".dsxprx-status[data-active=true] .dsxprx-dot{background:var(--dsw-alias-state-success-primary)}",
      ".dsxprx-status[data-enabled=false] .dsxprx-dot{background:var(--dsw-alias-label-tertiary)}",
      ".dsxprx-statusbody{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}",
      ".dsxprx-statusline{font-size:13px;font-weight:600;line-height:18px;color:var(--dsw-alias-label-primary)}",
      ".dsxprx-subline{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);word-break:break-all}",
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
      ".dsxprx-diagbar{display:flex;gap:8px}",
      ".dsxprx-diagbar input[type=text]{flex:1;min-width:0;box-sizing:border-box;padding:9px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-specific-input-major);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}",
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
        .then(function (res) { return res.json().catch(function () { return {}; }); })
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
    // ONE store for the whole client half: the header capsule and the settings
    // page live in different React trees (the settings shell renders its own
    // root), and per-apply stores left them showing different snapshots —
    // "header ON but panel OFF" (LESSONS §39). A module-level singleton makes
    // every contributor observe exactly one state.
    var sharedProxyStore = null

    function proxyStore() {
      if (sharedProxyStore === null) sharedProxyStore = createProxyStore()
      return sharedProxyStore
    }

    function createProxyStore() {
      var listeners = [];
      var snapshot = { status: "loading", value: undefined, writable: false, saving: false, error: "" };
      var inflight = null;
      var revision = 0;
      var lastToggle = 0;
      var tail = Promise.resolve();

      function unchanged(a, b) {
        return a.status === b.status && a.writable === b.writable && a.error === b.error
          && a.saving === b.saving && a.requested === b.requested && a.applied === b.applied
          && JSON.stringify(a.value) === JSON.stringify(b.value);
      }
      function emit(next) {
        if (unchanged(snapshot, next)) return;
        snapshot = next;
        listeners.slice().forEach(function (fn) {
          try { fn(); } catch (error) { console.error("[dsh-proxy-pro] listener failed:", error); }
        });
      }
      function refresh() {
        if (snapshot.saving) return tail;
        if (inflight !== null) return inflight;
        var start = revision;
        inflight = fetchJson("/config").then(function (data) {
          inflight = null;
          if (revision !== start) return;
          if (!data?.ok || !data.config) {
            emit({ status: "unavailable", value: undefined, writable: false, saving: false, error: data?.error || "" });
            return;
          }
          emit({ status: "ready", value: data.config, writable: data.writable !== false, saving: false, error: "" });
        });
        return inflight;
      }

      // Only the switch is optimistic. Keep the confirmed config separate so a
      // late acknowledgement never erases a newer click or an edited form.
      function update(patch) {
        var ticket = ++revision;
        if (typeof patch.enabled === "boolean") lastToggle = ticket;
        emit({ ...snapshot, saving: true, requested: patch.enabled ?? snapshot.requested, error: "" });
        var result = tail.then(async function () {
          var data = await fetchJson("/config", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(patch),
          });
          var pending = {
            saving: ticket !== revision,
            requested: ticket >= lastToggle ? undefined : snapshot.requested,
          };
          if (!data?.ok || !data.config) {
            var message = data?.error || "宿主未能保存配置，请重试。";
            emit({ ...snapshot, ...pending, error: message });
            throw new Error(message);
          }
          emit({ ...pending, status: "ready", value: data.config, applied: data.status,
            writable: data.writable !== false, error: "" });
        });
        // A rejected request must not cancel subsequent user actions.
        tail = result.catch(function () {});
        return result;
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
        refresh: refresh,
        update: update,
        clearError: function () { emit({ ...snapshot, error: "" }); },
        setEnabled: function (next) { return update({ enabled: next === true }); },
      };
    }

    /** Subscribe to the host-backed config store → `{ value, writable, ready }`.
     *  The subscribe/getSnapshot callbacks are identity-stable (`useCallback`)
     *  and the first load lives in an effect: calling `refresh()` from inside
     *  subscribe re-subscribed on every render and looped GET /config forever
     *  (review fix, LESSONS §40). */
    function useProxySettings(store) {
      var subscribe = useCallback(function (onChange) { return store.subscribe(onChange); }, [store]);
      var getSnapshot = useCallback(function () { return store.getSnapshot(); }, [store]);
      var snapshot = useSyncExternalStore(subscribe, getSnapshot);
      useEffect(function () { store.refresh(); }, [store]);
      var ready = snapshot.status === "ready" && snapshot.value !== undefined;
      return {
        value: ready ? snapshot.value : undefined,
        enabled: snapshot.requested ?? snapshot.value?.enabled ?? false,
        saving: snapshot.saving,
        applied: snapshot.applied,
        writable: snapshot.writable === true && ready,
        ready: snapshot.status === "unavailable" ? false : snapshot.status === "ready",
        unavailable: snapshot.status === "unavailable",
        error: snapshot.error || "",
      };
    }

    // ---- runtime facts (from /dsh-proxy-pro/api/status) ----
    /** Fetch the host status snapshot on mount and whenever `refreshKey`
     *  changes (config edits / mode switches). No timed polling: each pull
     *  makes the host re-read the system facts (pull-triggered refresh,
     *  idempotent — never reinstalls unless the proxy actually changed), so
     *  a viewer always sees fresh facts while the host's own 30s poll keeps
     *  following system-proxy changes unattended (§17). */
    function useStatusOnce(refreshKey) {
      var state = useState({ loading: true, status: null, error: "" });
      var setState = state[1];
      useEffect(function () {
        if (refreshKey === null) return;
        var alive = true;
        fetchJson("/status").then(function (data) {
          if (!alive) return;
          if (data === null || data.ok !== true) {
            setState({ key: refreshKey, loading: false, status: null, error: (data && data.error) || "status API unavailable" });
            return;
          }
          setState({ key: refreshKey, loading: false, status: data.status, error: "" });
        });
        return function () { alive = false; };
      }, [refreshKey]);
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
      var settings = useProxySettings(store);
      var mode = settings.value?.mode || "system";
      var modeLabel = mode === "rules" ? "规则" : mode === "system" ? "system" : mode === "custom" ? "custom" : "none";
      var active = settings.enabled && mode !== "none";
      function toggle() {
        if (settings.writable) store.setEnabled(!settings.enabled).catch(function () {});
      }
      var title = active
        ? "代理已开启（界面开关）· 点击关闭"
        : "代理已关闭 · 点击开启";
      if (settings.error) title = title + "\n最近一次写入失败：" + settings.error;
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
          "aria-pressed": active,
        },
        react.createElement("span", { className: "dsxprx-dot" }),
        react.createElement("span", { className: "dsxprx-hdrlabel" }, "代理 · " + (active ? "ON " + modeLabel : "OFF"))
      );
    }

    // Settings stay local until Apply. The separate enable switch and header
    // always operate on the last applied configuration, never a partial draft.
    function ProxyManagerPanel(props) {
      var store = props.store;
      var settings = useProxySettings(store);
      var value = settings.value || { enabled: false, mode: "system", customUrl: "", noProxy: "" };
      var draftState = useState({});
      var draft = draftState[0], setDraft = draftState[1];
      var form = { ...value, ...draft };
      var submitState = useState(false);
      var submitting = submitState[0], setSubmitting = submitState[1];
      var rules = form.mode === "rules";
      var ruleSource = form.ruleSource || "system";
      var custom = form.mode === "custom" || (rules && ruleSource === "custom");
      var dirty = form.mode !== value.mode || form.noProxy !== value.noProxy
        || (rules && (ruleSource !== (value.ruleSource || "system") || form.proxyRules !== value.proxyRules))
        || (custom && form.customUrl !== value.customUrl);
      var validUrl = !custom || isProxyAddress(form.customUrl);
      var valueKey = settings.ready && !settings.saving && !settings.applied
        ? JSON.stringify(value)
        : null;
      var runtime = useStatusOnce(valueKey);
      var diagState = useState("");
      var diagUrl = diagState[0];
      var setDiagUrl = diagState[1];
      var diagBusy = useState(false);
      var setDiagBusy = diagBusy[1];
      var diagResult = useState(null);
      var setDiagResult = diagResult[1];

      if (!settings.ready) {
        return react.createElement("div", { className: "dsxprx", "data-proxy-settings": true },
          react.createElement("p", { className: "dsxprx-hint" },
            settings.unavailable
              ? "宿主未提供配置接口（/dsh-proxy-pro/api/config）——请确认插件已完整安装、宿主已重启。"
              : "代理设置加载中…"));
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
      var statusLine = settings.saving ? (settings.enabled ? "正在应用代理设置…" : "正在保存设置…")
        : !cfgActive ? "代理未启用"
        : active && rulesNow ? "规则已生效 · 默认直连"
        : active ? "代理生效中 · " + shownUrl
        : status ? "代理未生效" : "代理状态待确认";
      var subLine = "";
      if (cfgActive && !settings.saving) {
        if (status && !active) {
          var reasons = {
            "invalid-custom-url": "请填写有效的自定义代理地址。",
            "invalid-rules": "代理清单中有无效规则，请修改后重新应用。",
            "system-proxy-off": "Windows 系统代理未开启或地址不可用。",
            "install-failed": "应用代理策略失败，请检查地址和宿主日志。"
          };
          subLine = reasons[status.reason] || status.reason || "未检测到可用代理。";
        } else if (rulesNow && active) {
          subLine = (status.proxyRules || "").trim() ? (systemNow ? "系统代理" : "自定义代理") + " · " + shownUrl : "清单为空，所有地址直连。";
        } else if (modeNow === "custom" && active) {
          subLine = "使用自定义代理";
        } else if (active) {
          subLine = "跟随 Windows 系统代理（自动刷新）";
        } else if (runtime.error !== "") {
          subLine = "无法读取 host 状态（" + runtime.error + "）。";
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
        setDraft(function (current) { return { ...current, [field]: next }; });
      }
      function applyDraft() {
        if (!writable || submitting || !dirty || !validUrl) return;
        var patch = { noProxy: (form.noProxy || "").trim() };
        if (form.mode === "system" || form.mode === "custom" || rules) patch.mode = form.mode;
        if (rules) {
          patch.ruleSource = ruleSource;
          patch.proxyRules = (form.proxyRules || "").trim();
        }
        if (custom) patch.customUrl = form.customUrl.trim();
        setSubmitting(true);
        store.update(patch).then(function () {
          // Keep changes made while the previous submission was in flight.
          setDraft(function (latest) {
            return Object.fromEntries(Object.entries(latest).filter(function (entry) {
              return entry[1] !== draft[entry[0]];
            }));
          });
          setDiagResult(null);
        }, function () { /* the shared store exposes the error and the draft stays editable */ })
          .finally(function () { setSubmitting(false); });
      }
      var diagKey = JSON.stringify([value, diagUrl.trim()]);
      function runDiag() {
        var target = diagUrl.trim();
        if (!target || diagBusy[0] || settings.saving || dirty) return;
        setDiagBusy(true);
        setDiagResult(null);
        fetchJson("/route?url=" + encodeURIComponent(target)).then(function (data) {
          setDiagResult({ key: diagKey, data: data === null ? { error: "诊断接口不可用" } : data });
        }).finally(function () { setDiagBusy(false); });
      }
      var diag = !dirty && diagResult[0]?.key === diagKey ? diagResult[0].data : null;
      /** 通道徽章：优先用 host 的 proxyBadge/directBadge（人话+色），缺失时回退旧判定。 */
      function channelBadge(name) {
        var b = diag && typeof diag[name] === "object" && diag[name] !== null ? diag[name] : null;
        if (b && b.text && b.tone) return b;
        var fallback = name === "proxyBadge" ? diag?.proxy : diag?.direct;
        if (!fallback) return { text: "未知", tone: "warn" };
        if (fallback.verdict === "usable") return { text: "链路通 · 目标正常响应", tone: "ok" };
        if (fallback.verdict === "degraded") return { text: "链路通 · 这次请求被目标拒绝", tone: "warn" };
        // 5xx：拿到了 HTTP 应答，链路通但服务端/网关报错（严重性误导修复：不算"链路不通"）
        if (fallback.kind === "gateway" || fallback.kind === "server-error") return { text: "链路通 · 目标/网关报错", tone: "warn" };
        if (fallback.unusable === true || fallback.verdict === "unusable") return { text: "链路不通 · 网络/代理问题", tone: "bad" };
        return fallback.ok ? { text: "链路通", tone: "ok" } : { text: "链路不通", tone: "bad" };
      }

      return react.createElement("div", { className: "dsxprx", "data-proxy-settings": true },

        // --- title: 代理配置 ---
        react.createElement("div", { className: "dsxprx-title" }, "代理配置"),

        // --- status line first, with a compact enable switch on its right ---
        react.createElement("div", { className: "dsxprx-status", "data-active": active ? "true" : "false", "data-pending": settings.saving, "data-enabled": settings.enabled, role: "status" },
          react.createElement("span", { className: "dsxprx-dot" }),
          react.createElement("div", { className: "dsxprx-statusbody" },
            react.createElement("span", { className: "dsxprx-statusline" }, statusLine),
            subLine ? react.createElement("span", { className: "dsxprx-subline" }, subLine) : null),
          react.createElement("label", { className: "dsxprx-switchwrap", "data-disabled": writable ? undefined : "true", title: "启用代理" },
            react.createElement("span", { className: "dsxprx-switch dsxprx-switch-sm", "data-on": settings.enabled ? "true" : "false" }),
            react.createElement("input", {
              type: "checkbox",
              checked: settings.enabled, "aria-label": "启用代理",
              disabled: !writable,
              onChange: function (event) { store.setEnabled(event.target.checked).catch(function () {}); },
            }))
        ),

        // --- last write failure (never fail silently: LESSONS §36) ---
        settings.error
          ? react.createElement("div", { className: "dsxprx-status", "data-active": "false", "data-proxy-error": true },
              react.createElement("span", { className: "dsxprx-dot" }),
              react.createElement("div", { className: "dsxprx-statusbody" },
                react.createElement("span", { className: "dsxprx-statusline" }, "配置写入失败"),
                react.createElement("span", { className: "dsxprx-subline" }, settings.error)))
          : null,

        // --- mode ---
        react.createElement("div", { className: "dsxprx-field" },
          react.createElement("label", { id: "dsxprx-mode" }, "代理模式"),
          react.createElement("div", { className: "dsxprx-radios", role: "radiogroup", "aria-labelledby": "dsxprx-mode" },
            [["system", "系统代理", "跟随 Windows 系统代理"], ["custom", "自定义地址", "使用下方自定义地址"],
              ["rules", "简单规则代理", "仅清单内的地址走代理"]].map(function (entry) {
              var modeValue = entry[0];
              var modeLabel = entry[1];
              var on = form.mode === modeValue;
              return react.createElement("label", { key: modeValue, className: "dsxprx-radio", "data-on": on ? "true" : "false", title: entry[2] },
                react.createElement("input", {
                  type: "radio",
                  name: "dsxprx-mode", value: modeValue,
                  checked: on,
                  disabled: !writable,
                  onChange: function () { change("mode", modeValue); },
                }),
                modeLabel);
            })
          ),
          react.createElement("span", { className: "dsxprx-hint" }, rules
            ? "仅清单内的地址走代理，其余直连。修改后点“应用配置”。"
            : "切换模式后点“应用配置”。上方开关只控制已应用的代理。")
        ),

        // --- upstream ---
        rules || custom ? react.createElement("div", { className: "dsxprx-upstream" },
        rules ? react.createElement("div", { className: "dsxprx-field" },
          react.createElement("label", { htmlFor: "dsxprx-source" }, "代理来源"),
          react.createElement("select", {
            id: "dsxprx-source", value: ruleSource, disabled: !writable,
            onChange: function (event) { change("ruleSource", event.target.value); },
          }, react.createElement("option", { value: "system" }, "系统代理（Windows）"),
            react.createElement("option", { value: "custom" }, "自定义地址"))
        ) : null,
        custom
          ? react.createElement("div", { className: "dsxprx-field" },
            react.createElement("label", { htmlFor: "dsxprx-url" }, "自定义代理地址"),
            react.createElement("input", {
              type: "text", id: "dsxprx-url", value: form.customUrl || "", "aria-invalid": !validUrl,
              disabled: !writable,
              placeholder: "http://127.0.0.1:7890",
              onChange: function (event) { change("customUrl", event.target.value); },
            }),
            react.createElement("span", { className: "dsxprx-hint", "data-invalid": !validUrl }, validUrl ? "支持 HTTP、HTTPS 或主机名加端口。" : "请输入有效地址，例如 http://127.0.0.1:7890。")
          )
          : null) : null,

        rules ? react.createElement("div", { className: "dsxprx-field" },
          react.createElement("label", { htmlFor: "dsxprx-rules" }, "代理清单"),
          react.createElement("textarea", {
            id: "dsxprx-rules", rows: 4, value: form.proxyRules || "", spellCheck: false,
            disabled: !writable, "aria-describedby": "dsxprx-rules-hint",
            placeholder: "github.com\n*.githubusercontent.com\napi.example.com:443",
            onChange: function (event) { change("proxyRules", event.target.value); },
          }),
          react.createElement("span", { className: "dsxprx-hint", id: "dsxprx-rules-hint" },
            "每行一条或用逗号分隔。域名和 IP 精确匹配，可加端口。*.example.com 仅匹配子域名。留空全部直连。")
        ) : null,

        // --- no_proxy ---
        react.createElement("div", { className: "dsxprx-field" },
          react.createElement("label", { htmlFor: "dsxprx-noproxy" }, "直连名单（NO_PROXY）"),
          react.createElement("input", {
            type: "text", id: "dsxprx-noproxy", value: form.noProxy || "",
            disabled: !writable,
            placeholder: "localhost,127.0.0.1,::1",
            onChange: function (event) { change("noProxy", event.target.value); },
          }),
          react.createElement("span", { className: "dsxprx-hint" }, (rules ? "直连名单优先。 " : "") + "用逗号分隔，localhost / 127.0.0.1 / ::1 始终直连。"),
          effectiveNoProxy
            ? react.createElement("span", { className: "dsxprx-subline" },
              (systemMerged ? "当前生效（含 Windows 系统 ProxyOverride 并入）：" : "当前生效：") + effectiveNoProxy)
            : null
        ),

        react.createElement("div", { className: "dsxprx-actions" },
          react.createElement("span", { className: "dsxprx-hint", role: "status" },
            !writable ? "此配置只读" : submitting ? "正在保存…" : dirty ? "有未应用的更改" : ""),
          react.createElement("button", { type: "button", className: "dsxprx-diagbtn", disabled: !dirty || submitting,
            onClick: function () { setDraft({}); store.clearError(); } }, "还原"),
          react.createElement("button", { type: "button", className: "dsxprx-diagbtn dsxprx-apply",
            disabled: !writable || !dirty || !validUrl || submitting, onClick: applyDraft }, "应用配置")
        ),

        // --- diagnostics ---
        react.createElement("div", { className: "dsxprx-diag" },
          react.createElement("label", { htmlFor: "dsxprx-diagurl" }, "路由诊断"),
          react.createElement("div", { className: "dsxprx-diagbar" },
            react.createElement("input", {
              id: "dsxprx-diagurl",
              type: "text",
              value: diagUrl,
              placeholder: "https://github.com/foo/bar",
              onChange: function (event) { setDiagUrl(event.target.value); },
              onKeyDown: function (event) { if (event.key === "Enter") runDiag(); },
            }),
            react.createElement("button", { type: "button", className: "dsxprx-diagbtn", onClick: runDiag, disabled: diagBusy[0] || dirty || settings.saving || !diagUrl.trim() }, diagBusy[0] ? "测试中…" : "测试路由")
          ),
          react.createElement("span", { className: "dsxprx-hint" }, dirty ? "请先应用或还原配置，再测试路由。"
            : rulesNow ? "仅测试实际选中的线路，并显示命中的规则。"
            : "同时测「走代理」与「直连」两条通道并给出推荐，可判断该域名该不该加进 NO_PROXY。"),
          diag !== null
            ? react.createElement("div", { className: "dsxprx-diagout" },
              diag.error
                ? react.createElement("span", null, "诊断失败：" + diag.error)
                : diag.channel === "policy" && diag.probe ? [
                  react.createElement("strong", { key: "route", className: "dsxprx-statusline" },
                    diag.route === "unknown" ? "未测试" : diag.rule ? "代理 · 命中 " + diag.rule : "直连 · " + (!value.enabled ? "代理未启用" : diag.bypassed ? "直连名单优先" : "未命中代理清单")),
                  react.createElement("span", { key: "probe" }, diag.probe.short),
                  diag.probe.note ? react.createElement("span", { key: "note", className: "dsxprx-diagwhy" }, diag.probe.note) : null,
                  diag.probe.fix ? react.createElement("span", { key: "fix", className: "dsxprx-diagwhy" }, diag.probe.fix) : null,
                ]
                : [
                  react.createElement("span", { key: "r" }, "策略判定： " + diag.route + (diag.bypassed ? "（NO_PROXY 命中）" : "")),
                  react.createElement("span", { key: "codes" }, "状态码: 走代理 " + ((diag.proxy && diag.proxy.status) || "—") + " · 直连 " + ((diag.direct && diag.direct.status) || "—")),
                  react.createElement("span", { key: "px", className: "dsxprx-diagprobe" },
                    react.createElement("span", { className: "dsxprx-diotag" }, "走代理"),
                    react.createElement("span", { className: "dsxprx-verdict", "data-tone": channelBadge("proxyBadge").tone }, channelBadge("proxyBadge").text)
                  ),
                  react.createElement("span", { key: "dx", className: "dsxprx-diagprobe" },
                    react.createElement("span", { className: "dsxprx-diotag" }, "直连"),
                    react.createElement("span", { className: "dsxprx-verdict", "data-tone": channelBadge("directBadge").tone }, channelBadge("directBadge").text)
                  ),
                  diag.verdict ? react.createElement("span", { key: "v", className: "dsxprx-diagverdict" },
                    react.createElement("span", { className: "dsxprx-verdictlarge" }, "推荐： " + (diag.short || "未知")),
                    diag.why ? react.createElement("span", { className: "dsxprx-diagwhy" }, "可能原因： " + diag.why) : null,
                    diag.fix ? react.createElement("span", { className: "dsxprx-diagfix" }, "挽救措施： " + diag.fix) : null
                  ) : null,
                  diag.proxy && diag.proxy.note ? react.createElement("span", { key: "np", className: "dsxprx-diagnote" }, "代理复测：" + diag.proxy.note) : null,
                  diag.direct && diag.direct.note ? react.createElement("span", { key: "nd", className: "dsxprx-diagnote" }, "直连复测：" + diag.direct.note) : null,
                  diag.hint ? react.createElement("span", { key: "h" }, "提示： " + diag.hint) : null,
                ]
            )
            : null
        ),

        react.createElement("span", { className: "dsxprx-hint" }, "对话中的模型会实时感知代理状态（系统提示中标注），并可用 proxy_status / proxy_set / proxy_test / proxy_config 查询或临时切换。")
      );
    }

    /**
     * Browser plugin body: create the host-backed config store, then register
     * the conversation header button and the 代理配置 settings section.
     * @param ctx - client cordis context.
     */
    function apply(ctx) {
      var store = proxyStore();
      ctx.effect(function () { return function () { /* no timers to clear */ }; }, "dsh-proxy-pro: config store");
      ctx.slots.inject("settings.section", function () {
        return ctx.slots.register({
          name: "settings.section",
          id: "dsh-proxy-pro",
          order: 20,
          label: "代理配置",
        }, function Section() {
          return react.createElement(ProxyManagerPanel, { store: store });
        });
      });
      ctx.slots.inject("conversation.session.header.utilities", function () {
        return ctx.slots.register({
          name: "conversation.session.header.utilities",
          id: "dsh-proxy-pro",
          order: 10,
          label: "代理",
        }, function Header() {
          return react.createElement(ProxyHeaderButton, { store: store });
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
      "slots",
    ];
    return module.exports;
  },
});
