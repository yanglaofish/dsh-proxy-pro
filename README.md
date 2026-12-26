# dsh-proxy-pro

为 DeepSeek Harness 配置系统代理或自定义代理，切换代理开关并诊断每个网址的连接情况。

## 安装

用 `dsh --version` 或桌面版的“关于”查看内核版本。Web 版按版本选择一条命令。请保留包名末尾的 `@2` 或 `@3`，省略后会跟随 npm 的 `latest`，可能装到与内核不兼容的版本。

**DSH 0.3.x（从 0.3.0-rc.2 起）使用插件 3.x**

```sh
dsh plugin --profile web add @yanglaofish/dsh-proxy-pro@3
```

**DSH 0.2.x（从 0.2.0-rc.2 起）使用插件 2.x**

```sh
dsh plugin --profile web add @yanglaofish/dsh-proxy-pro@2
```

安装后运行 `dsh web`。桌面版在插件管理中填写下表的 npm 包名。从 GitHub 安装时，用同一行的安装源替换包名。

| DSH | 桌面版 npm 包名 | GitHub 安装源 |
| --- | --- | --- |
| 0.3.x | `@yanglaofish/dsh-proxy-pro@3` | `github:yanglaofish/dsh-proxy-pro#dsh3.x` |
| 0.2.x | `@yanglaofish/dsh-proxy-pro@2` | `github:yanglaofish/dsh-proxy-pro#dsh2.x` |

[插件 3.0.2](https://github.com/yanglaofish/dsh-proxy-pro/releases/tag/v3.0.2) 支持 DSH `>=0.3.0-rc.2 <0.4.0-0`。Windows 实测覆盖 Web 0.3.0-rc.2、rc.4、rc.5 和桌面内核 [0.3.0-rc.5](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.3.0-rc.5)。在 DSH 0.2.2-rc.5 上实测，`@2` 安装的是 2.0.4。

建议通过 npm 安装。使用本地 `link:` 时，路由诊断可能无法加载宿主的 undici。

## 3.0.2 · 代理配置与响应速度

- 切换“系统代理”和“自定义地址”会立即显示对应表单。地址和直连名单在本地编辑，点击“应用配置”一次提交。点击“还原”恢复已保存的配置。
- 总开关和会话顶部开关仍可一键切换，使用已经应用的配置。等待宿主确认时可以继续编辑或再次切换。状态栏只在宿主确认后显示代理生效。
- 保存失败会保留表单供重试。连续操作按顺序提交，后台应用期间收到新设置会再检查一次，确保最终策略一致。

## 3.0.1 · 路由诊断

- 修复 [#4 评论](https://github.com/yanglaofish/dsh-proxy-pro/issues/4#issuecomment-8066621912) 中提到的诊断误报。若 HEAD 返回 500，插件会在同一通道用 GET 复测一次。面板和 `proxy_test` 会显示两次结果，持续返回 500 时建议核对上游和代理日志。
- 识别 HTTP 转发和 CONNECT 隧道中的 407 认证错误。仅凭 407 无法判断代理使用的认证方式。

## 3.0.0 · DSH 0.3

适用于 DSH `>=0.3.0-rc.2 <0.4.0-0`。DSH 0.2 用户请继续使用 `@yanglaofish/dsh-proxy-pro@2`。

- 修复 [#4](https://github.com/yanglaofish/dsh-proxy-pro/issues/4) 中的面板 403。DSH 先校验来源和凭据，插件只允许有效的所有者身份管理代理。
- 设置页根据宿主返回的状态显示代理是否生效。应用策略失败后会重新尝试，恢复原地址也能重新安装策略。
- 路由诊断按目标协议选择系统代理，沿用宿主的直连规则，同时探测两条通道。修复嵌套 407 漏报、5xx 误判及 GET 复测后未释放响应体的问题。

## 功能

一个 DeepSeek Harness（DSH）插件的**代理管理器**：把整个运行时（模型请求、web_search / web_fetch、spawned 工具）统一路由到 **Windows 系统代理**或**自定义地址**，并提供随时可见、一键切换、可诊断的体验。

区别于原 dsh-plugin-proxy 的核心差异：

- **web_fetch / web_search 真正走代理**。原插件只换 undici 全局 dispatcher + env，而 `dsh-web-fetch-http` 的 `proxyRouteFor()` 只读 `@deepseek-ai/dsh-http-proxy` 的模块级策略——本插件通过 `installProxyFromEnvironment()` 纳入这条通道，web_fetch 的网络故障（`fetch failed`）被根治。
- **对话头部一键开关**：每会话头部胶囊按钮（绿 = ON / 红 = OFF），点击即切换；「关→开」兼作手动重检——触发 host 现读注册表并重新应用，代理出问题时直接在头部拨一下即可。
- **设置页「代理配置」**：显示运行时事实（生效地址 / 原因 / 直连名单）而非设置推断；模式仅「系统代理（Windows）/ 自定义地址」两个选项；内置按 URL 的路由诊断（PROXIED / DIRECT 判定 + 强制走代理 / 强制直连双通道探测 + NTLM 提示）。
- **单一传输通道**：env + dispatcher + 策略由 dsh-http-proxy 一体管理，插件不直接触碰 undici，杜绝双实例错版（`UND_ERR_INVALID_ARG`）。
- **幂等内核**：`effKey` 相同只刷快照、绝不重装 dispatcher——读型 API 与轮询永不触发重组（修复过"每次拉都重装导致桌面卡顿"的根因）；「拉时现读」让页面看到的永远是新鲜事实而无需任何定时器。
- **干净卸载**：卸除时恢复 env / dispatcher / 策略，fire-and-forget 后台排空 keep-alive。

> 全部踩坑与设计决策见 [`docs/LESSONS.md`](docs/LESSONS.md)（必读），规格与验收清单见 [`docs/SPEC.md`](docs/SPEC.md)。

`2.0.4` 让面板复用宿主 `connection.requestRejection()`，支持已声明的可信域名与
反向代理，并执行宿主的 Origin、端口和凭据校验；没有 connection 时保留 loopback 同源围栏。
验证与恢复方式见 [兼容性记录](docs/COMPATIBILITY-20261028.md)。

`2.0.3` 已修复 [issue #2](https://github.com/yanglaofish/dsh-proxy-pro/issues/2) 中
`proxy_test` 无法返回结果的问题：补齐代理与直连徽标的 Schema 声明，保留原有诊断和严格字段检查。

## 使用

**对话头部胶囊按钮** —— 每会话头部右侧的「代理 · ON system / OFF」：绿点 = 代理生效、红点 = 关闭；一点切换总开关。头部按钮为配置驱动（打开即绿、零轮询），「关→开」操作触发 host 现读系统注册表并重新应用——代理状态异常时，直接在头部拨一下即可重检修复。

**设置 → 代理配置** ——

- **状态行（置顶）**：生效地址 + 原因说明；右侧开关立即响应，状态栏显示宿主确认的结果。
- **代理地址来源**：仅「系统代理（Windows）」与「自定义地址」两个选项。「不使用代理」模式已从界面与 `proxy_config` 工具移除（scheme 保留 `none` 仅解析旧配置残留）。
- **自定义地址**支持 `http://host:port`、`https://host:port` 和 `host:port`。确认后点“应用配置”。
- **直连名单（NO_PROXY）**：编辑框下方显示**当前生效名单**；`system` 模式自动并入 Windows 系统 ProxyOverride（标注「含并入」），`custom` 模式只保留你自己的名单（不并入系统白名单）。
- **路由诊断**：输入 HTTP 或 HTTPS 地址，点击「测试路由」同时对比代理与直连结果。探测会主动尝试直连目标。

**模型侧** —— 系统提示实时标注代理状态；四个工具：

- `proxy_status` — 查询当前状态：是否走代理、生效地址、NO_PROXY 名单、来源。
- `proxy_set` — 一键开/关整个运行时（改配置持久化并立即生效）。
- `proxy_test` 同时检测代理和直连，显示路由、NO_PROXY 命中情况及复测结果。HTTP 407 会给出代理认证提示。
- `proxy_config` — 读/改配置：开关、模式（system / custom）、自定义地址、NO_PROXY；可只传任意子集。

## 配置（`settings.yaml` `proxy:` 段，零迁移）

```yaml
proxy:
  enabled: false
  mode: system          # system | custom（none 仅解析旧配置残留）
  customUrl: http://127.0.0.1:7890
  noProxy: localhost,127.0.0.1,::1
  systemPollMs: 30000
```

## 卸载

```sh
dsh plugin --profile web remove @yanglaofish/dsh-proxy-pro
dsh plugin --profile test remove @yanglaofish/dsh-proxy-pro
```

卸载即恢复原始路由行为，不留残留。

## 技术方案

### 整体架构

插件由「宿主侧」（Node，随 DSH 主进程运行）与「客户端侧」（浏览器 bundle，随 Web UI 运行）两部分组成，通过 `/dsh-proxy-pro/api/*` 自注册 HTTP 接口衔接（浏览器信任围栏保护）。宿主侧为原生 ESM（无编译步骤），客户端侧为手写 `react.createElement` 的原生 JS bundle。

```
dsh-proxy-pro
├── lib/
│   ├── index.js               宿主侧（原生 ESM，无需编译）
│   │   ├── apply()           settings 钩子 → 幂等 sync → 4 个工具 →
│   │   │                     systemPrompt 段 → webServer API → 30s poll → teardown
│   │   └── 模块级函数        probeTarget / forceChannelProbe（双通道探测）、
│   │                         browser-trust fence（loopback + sec-fetch-site + origin）
│   ├── client.js              客户端 bundle（__ModuleLoader__ 包装）
│   │   ├── ProxyHeaderButton   对话头部胶囊：配置驱动、点击切换、关→开重检
│   │   └── ProxyManagerPanel   设置页：状态行+开关、模式、自定义地址、直连名单、路由诊断
│   ├── proxy-core.js          纯逻辑层（零 DSH 依赖，可独立单测）
│   └── tool-schemas.js        dsh-tools 值 schema（编译前置校验）
├── cordis.patch.yml          bundle patch：挂载宿主侧插件行
├── test/
│   ├── proxy-core.test.mjs    逻辑层单测（26 条）
│   └── tool-schema.test.mjs   工具 schema 编译前置校验（真实编译器）
├── README.md
└── package.json              bundle 清单：exports + dsh.client 声明（v1.0.0）
```

**核心设计原则**：单一传输通道 + 幂等内核。所有路由决策经 `installProxyFromEnvironment(envLike)` 一个通道落地（写 env → 装 per-origin dispatcher → 模块级策略供 `proxyRouteFor()` 读取，web_fetch 因此也走代理）；`sync()` 以 effKey 幂等——有效状态未变时只刷新快照、绝不重装 dispatcher。「拉时现读」：client 每次拉 `/status` 都触发一次幂等 requestSync（同状态零重装），页面看到的永远是新鲜事实而无需任何定时器；host 30s poll 独立承担无人值守跟随——设置页关闭时系统代理变化仍会被发现并重新应用。

### 关键模块

| 模块 | 职责 |
| --- | --- |
| `resolveProxyState / composeNoProxy` | 由配置 +（system 模式）实时注册表事实推导生效代理；系统 ProxyOverride **仅在 system 模式**并入 NO_PROXY，custom 模式保留用户自己的名单 |
| `makeSystemProxyReader` | 三次 `reg.exe` 查询（ProxyEnable / ProxyServer / ProxyOverride）解析为事实集 |
| `sync / requestSync / effKey` | 幂等应用：写 env + dispatcher + 策略只发生在有效状态真正变化时；合并并发触发 |
| `probeTarget / forceChannelProbe` | 支持按策略、强制代理和强制直连三种探测方式，识别 407 并提示检查代理凭据 |
| `isTrustedPanelRequest` | 镜像 dsh 官方 `/api` 围栏：Host loopback（防 DNS rebinding）+ sec-fetch-site 同源 + Origin 校验 |
| `useStatusOnce / useProxySnapshot` | client 侧：配置驱动显示 + 拉时现读；快照经 settingsScope 订阅 |

### 数据流

**拉取（/status）**：client 拉取 → host `await requestSync()`（读注册表 → effKey 比较 → 未变仅刷快照，变了才重装）→ 返回最新 summarize 快照。无定时轮询。

**切换（/toggle、头部按钮、proxy_set）**：settings 更新 → host 钩子 requestSync → 现读注册表 + 重应用 → 快照更新；幂等保证同状态重复调用零开销。

**跟随（30s poll）**：仅 system 模式且启用时读注册表，事实变化才 requestSync（`systemFactsEqual` 比较含 http/https 单边变化）。

**排查（工具链路）**：`proxy_status` / `proxy_test` / `proxy_config` / `proxy_set` 的 execute 均先 `requestSync()`——模型排查时看到的永远是最新注册表事实与生效状态。

### 关键设计细节

- **幂等 sync（LESSONS §17）**：effKey 含 active / url / http / https / noProxy / reason——https 单边变化也会触发重装，`HTTPS_PROXY` 真正切换；读型 API 与轮询永不触发无条件重装（旧版"每次拉都重装"是桌面卡顿根因）。
- **卸载不卡**：disposer 的 `agent.close()` 排空 keep-alive 可能阻塞数秒，卸除改为 fire-and-forget，让连接池后台排空。
- **面板访问控制**：路由声明 `auth: 'required'`。宿主检查 Host、Origin 和凭据，插件确认所有者身份仍然有效。
- **工具 schema 前置校验**：`test/tool-schema.test.mjs` 用真实 dsh-tools 编译器在应用启动前编译全部工具 schema——boot-time 崩溃类问题不再出现（LESSONS §15）。
- **依赖取舍**：undici 零直接依赖（避免实例错版）；peerDependencies 对齐运行时 `@deepseek-ai/*` 版本（解析由 DSH profile resolver 兜底到 app 副本）。

## 开发

本地测试使用 Node.js 24（与发布 CI 一致）。多 profile 分别运行在独立进程中，
可以使用不同监听端口并共用同一个上游代理；每个页面只能向自己的 `host:port`
提交插件配置。此校验不影响代理端口、内网源或 `NO_PROXY`。

启动会在插件初始化完成前应用已保存的代理配置；默认关闭时不改动已有传输。
状态、系统提示和诊断提示会隐藏代理 URL 中的认证信息，连接参数及配置编辑框仍保留完整值。

```sh
# 安装隔离的真实运行时，运行完整测试与双进程验证
npm install --prefix .test-runtime --no-save @deepseek-ai/dsh@0.3.0-rc.4
npm test
node scripts/verify-desktop-runtime.mjs .test-runtime
```

装有官方 Windows 桌面版时，可额外运行真实内核验证（替换为本机安装目录）：

```powershell
node scripts/verify-desktop-runtime.mjs 'E:\Agenttools\deepseek\app'
```

该验证在两个隔离进程内加载桌面版自带依赖，以本地测试代理检查认证、启动首请求、
直连和关闭一方后的进程隔离，同时执行真实工具 schema 编译；不会修改已安装的 profile。

- 纯逻辑层 `lib/proxy-core.js` 零 DSH 依赖，可独立单测。
- **GitHub 安装模式**：改代码需 `git push` 后 `pnpm update @yanglaofish/dsh-proxy-pro` 再重启 `dsh web` 生效。
- **npm 安装模式**：bump 版本 → `npm publish --access=public --registry=https://registry.npmjs.org --replace-registry-host=never` 后，profile 内 `pnpm add @yanglaofish/dsh-proxy-pro@最新版` 再重启 `dsh web` 生效。（scoped 包发布必须 `--access=public`；本机 npm 默认 registry 被公司镜像接管且 `replace-registry-host` 会重写 GET——发布与验证一律显式 `--registry` 官方源 + `--replace-registry-host=never`。）
- **本地开发模式**（改代码重启即生效）：`dsh plugin --profile web add file:../../plugins/dsh-proxy-pro`。

## 许可

MIT
