# Proxy Pro for DeepSeek Harness

English · [简体中文](README.md)

Use the Windows proxy, a custom proxy or a host list for DSH. The conversation header lets you switch the proxy on and off. **Settings → Proxy settings** shows which route is active and lets you test individual URLs.

## 4.0.1-alpha.1 · DSH 0.4.1-alpha.2

Checks proxy startup against the new Cordis lifecycle contract. This preview uses the npm alpha channel. For DSH 0.4.0-rc.2, keep 4.0.0 unless testing the preview.

```sh
dsh plugin --profile web add @yanglaofish/dsh-proxy-pro@4.0.1-alpha.1
```

## Language in 4.0.0

Choose Chinese or English in **Settings → General → Language**. The sidebar, conversation header, form labels, validation messages and route results update immediately. Other built-in DSH languages use English.

Changing language preserves the current conversation, unfinished edits, credentials, rules, bypass list and test URL. It does not save your settings or run another test. Addresses, hostnames, tool names and raw errors from external services stay in their original form.

Drafts and test results stay in memory for the current connection. When you return to Proxy settings, the plugin checks access and the saved configuration before displaying the form. Changes made elsewhere, reconnecting, losing access or unloading the plugin clear this temporary state.

## Installation

Check the DSH version in **About** or run `dsh --version`. Only an authenticated owner can access the panel. The default branch `master` tracks `dsh4.x` for DSH 0.4. For earlier versions, keep the `@2` or `@3` suffix or select the matching GitHub branch.

| DSH | Published npm package | GitHub source |
| --- | --- | --- |
| 0.4.x from 0.4.0-rc.1 | `@yanglaofish/dsh-proxy-pro@4.0.0` | `github:yanglaofish/dsh-proxy-pro#dsh4.x` |
| 0.3.x from 0.3.0-rc.2 | `@yanglaofish/dsh-proxy-pro@3` | `github:yanglaofish/dsh-proxy-pro#dsh3.x` |
| 0.2.x from 0.2.0-rc.2 | `@yanglaofish/dsh-proxy-pro@2` | `github:yanglaofish/dsh-proxy-pro#dsh2.x` |

**[4.0.0 stable](https://github.com/yanglaofish/dsh-proxy-pro/releases/tag/v4.0.0)** supports DSH `>=0.4.0-rc.1 <0.5.0-0`. Enter `@yanglaofish/dsh-proxy-pro@4.0.0` in the Desktop plugin manager or run the following commands for the Web profile.

```sh
dsh plugin --profile web add @yanglaofish/dsh-proxy-pro@4.0.0
dsh web
```

Use `@dsh4` or `@4` to track stable 4.x releases. **The npm `latest` tag has moved from 3.x to 4.x.** On DSH 0.3, specify `@3`.

Desktop and Web have separate plugin installations. Restart the corresponding DSH instance after installation. On DSH 0.3, [pnpm’s minimum release age](https://pnpm.io/settings/dependency-resolution#minimumreleaseage) may cause `@3` to resolve to an earlier 3.x version. To pin 3.1.0, enter `@yanglaofish/dsh-proxy-pro@3.1.0` on Desktop or use the following Web command.

```sh
dsh plugin --profile web add @yanglaofish/dsh-proxy-pro@3.1.0
```

When linking the plugin locally, keep the `undici` peer dependency so diagnostics can use the host's copy.

## Configure the proxy

1. Open **Settings → Proxy settings** and choose a mode.
   - **System proxy** follows the Windows proxy and merges Windows exceptions into the bypass list.
   - **Custom address** accepts `http://host:port`, `https://host:port` or `host:port`.
   - **Simple rules** uses a Windows or custom upstream for listed destinations. Everything else connects directly.
2. Enter the address and lists for your mode. Click **Apply** to save them together, or **Revert** to return to the saved values. A failed save leaves your edits available for retry.
3. Turn on **Enable proxy**. The header and settings switches always use the last applied configuration. The header dot indicates the switch position. Check the status in Settings to confirm that the host has applied the proxy.
4. Enter a full HTTP or HTTPS URL in **Route diagnostics** and click **Test route**.

Switching off and back on refreshes the saved configuration and reads the current Windows settings when applicable. Proxy credentials remain in the editable address and connection options. The status, prompt and authentication example omit the username and password.

## Simple rules

Enter one host per line or separate entries with commas.

```text
github.com
*.github.com
*.githubusercontent.com
api.example.com:443
192.0.2.12
[2001:db8::1]:8443
```

- An exact domain matches only that host. `*.github.com` covers subdomains at all levels. Include both forms to proxy the parent domain and its subdomains.
- A port limits the rule to that destination port, including the implicit port of an HTTPS URL. IP rules match literal addresses. Omit schemes, paths, CIDR ranges and a standalone `*`.
- Loopback destinations and the **Bypass list (NO_PROXY)** take precedence. An empty proxy list sends everything directly. Once the rules are active, a failed upstream connection for a matching destination returns an error without retrying directly.

Rules mode runs a local relay on `127.0.0.1` with temporary credentials. It checks HTTP requests individually and uses the CONNECT host and port for HTTPS. TLS stays between the client and the destination. Disabling the proxy, changing modes or unloading the plugin stops the relay.

## Read diagnostic results

System and custom modes compare proxy and direct requests. Simple rules tests only the selected route and shows the matching rule or the reason for direct access. This keeps unlisted destinations out of the upstream proxy. Language changes reuse the same diagnostic result.

| Result | What to check |
| --- | --- |
| HTTP 401 | The endpoint responded. Supply credentials in the actual request. |
| HTTP 407 | Check the proxy credentials and authentication method. The status alone does not identify the method. |
| HTTP 403, 404 or 429 | Check permissions, the exact endpoint and rate limits. |
| HTTP 5xx | Compare available routes and inspect proxy logs, upstream connectivity and service status. |
| DNS or connection error | Check the host, network, upstream address and port. Verify the proxy and bypass lists. |

The test starts with HEAD. For 404, 405, 500 or 501, it retries once using GET on the same route and reports both results.

## Scope and settings

Proxy Pro controls model and web requests in DSH and child processes that honor its proxy environment. Tools with independent settings and processes that ignore these variables may use a different route. The plugin leaves Windows proxy settings unchanged.

The model receives a status summary in the system prompt. It can inspect the current state with `proxy_status`, switch the proxy with `proxy_set`, test a URL with `proxy_test`, and inspect or edit settings with `proxy_config`.

```yaml
enabled: false
mode: rules          # system | custom | rules
ruleSource: custom   # system | custom
proxyRules: "github.com,*.github.com,*.githubusercontent.com"
customUrl: http://127.0.0.1:7890
noProxy: localhost,127.0.0.1,::1
systemPollMs: 30000
```

The Windows refresh interval (`systemPollMs`) is set in the composition. The other fields can be updated at runtime. Proxy Pro refreshes the status on demand and reinstalls the transport only when the effective policy changes.

To remove the plugin from the Web profile, run the following command. Unloading restores the previous transport settings.

```sh
dsh plugin --profile web remove @yanglaofish/dsh-proxy-pro
```

## Development

The host runs native ESM in `lib/index.js`. The browser loads `lib/client.js` through DSH's module loader. The bilingual panel registers its dictionaries with the DSH locale service. Plugin descriptions and detail document paths are in `locale/en.json` and `locale/zh.json`.

Run the checks from the repository using Node.js 24. Set `CHROME_PATH` to a local Chrome or Edge executable, or use a Chromium installation managed by Playwright.

```sh
npm install --prefix .test-runtime --no-save @deepseek-ai/dsh@0.4.0-rc.2 react@18.3.1 react-dom@18.3.1 playwright
npm test
npm run test:browser
node scripts/verify-desktop-runtime.mjs .test-runtime
```

The browser test loads the DSH locale runtime and React in an isolated 320-pixel browser window. It substitutes a local test transport for external connections. To reuse installed dependencies, set `DSH_UI_RUNTIME` to their project directory and `DSH_LOCALE_MODULE` to the path of `dsh-client-locale/lib/client.js`. The desktop check also accepts the Desktop installation directory and uses two isolated processes with a local test proxy.

## License

[MIT](LICENSE)
