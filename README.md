# dsh-proxy-pro

[English](README-en.md) · 简体中文

为 DeepSeek Harness 配置系统代理、自定义代理或按清单分流，并诊断每个网址的连接情况。

## 4.0.1-alpha.1 · DSH 0.4.1-alpha.2

增加新版 Cordis 启动返回值检查，验证代理策略初始化。此预览版通过 npm alpha 标签发布。使用 DSH 0.4.0-rc.2 时可继续使用 4.0.0。

```sh
dsh plugin --profile web add @yanglaofish/dsh-proxy-pro@4.0.1-alpha.1
```

## 4.0.0 · 跟随 DSH 语言

在 DSH 的「设置 → 通用设置 → 语言」切换中文或英文。「代理配置」侧栏、设置面板、会话顶部开关、错误提示和路由诊断结果会一起更新。选择其他内置语言时显示英文。插件没有单独的语言开关。

切换语言会保留尚未应用的地址、凭据、代理清单、直连名单和测试网址，既不提交配置，也不重新发起诊断。网址、规则、系统或第三方返回的原始错误以及工具名保留原文。

草稿和诊断结果仅在当前连接的内存中保存。返回代理配置页时，插件先向宿主确认访问权限和已保存的配置。若其他地方更改了配置、连接重建、访问权限失效或插件卸载，临时内容会清除。

## 安装

用 `dsh --version` 或桌面版的「关于」查看内核版本。`master` 与 `dsh4.x` 同步，适配 DSH 0.4。旧版 DSH 请保留包名末尾的 `@2` 或 `@3`，或指定对应的 GitHub 分支。

**DSH 0.4.x（从 0.4.0-rc.1 起）使用插件 4.x**

**[4.0.0 正式版](https://github.com/yanglaofish/dsh-proxy-pro/releases/tag/v4.0.0)** 支持 DSH `>=0.4.0-rc.1 <0.5.0-0`。桌面版在插件管理中填写 `@yanglaofish/dsh-proxy-pro@4.0.0`。Web 版运行下面的命令。面板仅允许通过宿主认证的所有者访问。

```sh
dsh plugin --profile web add @yanglaofish/dsh-proxy-pro@4.0.0
```

使用 `@dsh4` 或 `@4` 跟随 4.x 正式版。**npm 的 `latest` 已从 3.x 升至 4.x。** DSH 0.3 用户请指定 `@3`。

**DSH 0.3.x（从 0.3.0-rc.2 起）使用插件 3.x**

```sh
dsh plugin --profile web add @yanglaofish/dsh-proxy-pro@3
```

受 [pnpm 新版本等待期](https://pnpm.io/settings/dependency-resolution#minimumreleaseage)影响，`@3` 可能安装较早的 3.x 版本。需要固定到 3.1.0 时，桌面版填写 `@yanglaofish/dsh-proxy-pro@3.1.0`，Web 版运行下面的命令。

```sh
dsh plugin --profile web add @yanglaofish/dsh-proxy-pro@3.1.0
```

**DSH 0.2.x（从 0.2.0-rc.2 起）使用插件 2.x**

```sh
dsh plugin --profile web add @yanglaofish/dsh-proxy-pro@2
```

安装后重启对应的 DSH 实例。桌面版和 Web 版分别安装。下表列出了各代际的安装源。

| DSH | 已发布的 npm 安装源 | GitHub 安装源 |
| --- | --- | --- |
| 0.4.x | `@yanglaofish/dsh-proxy-pro@4.0.0` | `github:yanglaofish/dsh-proxy-pro#dsh4.x` |
| 0.3.x | `@yanglaofish/dsh-proxy-pro@3` | `github:yanglaofish/dsh-proxy-pro#dsh3.x` |
| 0.2.x | `@yanglaofish/dsh-proxy-pro@2` | `github:yanglaofish/dsh-proxy-pro#dsh2.x` |

[插件 3.1.0](https://github.com/yanglaofish/dsh-proxy-pro/releases/tag/v3.1.0) 支持 DSH `>=0.3.0-rc.2 <0.4.0-0`。Windows 实测覆盖 Web 0.3.0-rc.2、rc.4、rc.5 和桌面内核 [0.3.0-rc.5](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.3.0-rc.5)。在 DSH 0.2.2-rc.5 上实测，`@2` 安装的是 2.0.4。

建议通过 npm 安装。使用本地 `link:` 时，请保留 `undici` 的 peer 依赖声明：DSH 只把 `peerDependencies` 里声明的包路由到宿主副本，缺少声明时路由诊断会报「undici 未能加载」。

## 3.1.0 · 简单规则代理

新增[代理清单模式（#3）](https://github.com/yanglaofish/dsh-proxy-pro/issues/3)。只有命中清单的地址走代理，其他地址默认直连。升级后原有配置继续沿用原模式。

1. 在「设置 → 代理配置」选择第三项「简单规则代理」。
2. 选择 Windows 系统代理或填写自定义 HTTP(S) 代理地址。
3. 在「代理清单」里每行写一条规则，也可以用逗号分隔。点击「应用配置」，然后打开总开关。
4. 在「路由诊断」输入完整网址。规则模式只测试选中的线路，结果会显示命中哪条规则，或为何直连。

```text
github.com
*.github.com
*.githubusercontent.com
api.example.com:443
192.0.2.12
[2001:db8::1]:8443
```

- `github.com` 精确匹配该域名。`*.github.com` 匹配其下所有层级的子域名。两者都要代理时请分别填写。
- `api.example.com:443` 只匹配目标端口 443，包括省略默认端口的 HTTPS 地址。IP 规则只匹配直接填写的 IP。规则中不填写协议、路径、CIDR 或单独的 `*`。
- 默认直连，清单为空时全部直连。回环地址和直连名单优先级最高。选择系统代理时还会合并 Windows 代理例外。代理生效后，已匹配的请求在上游连接失败时会报错，不自动改为直连。
- 规则模式在本机 `127.0.0.1` 上启用需要临时凭据的转发端口。普通 HTTP 按请求分流，HTTPS 按 CONNECT 的目标主机和端口分流，TLS 由客户端和目标站完成。切换到其他模式、关闭开关或卸载插件时停止监听。
- 作用范围是 DSH 的 HTTP(S) 请求和采用其代理环境的子进程。独立设置代理、忽略环境变量的工具以及 DSH 启动前已指定代理的子进程可能使用其他线路。插件不改 Windows 系统代理设置。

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

Proxy Pro 管理 DSH 的模型请求、网页请求和采用代理环境的子进程。系统代理与自定义地址默认使用代理，简单规则代理默认直连。

- **对话头部一键开关**：每会话头部胶囊按钮（绿 = ON / 红 = OFF），点击即切换；「关→开」兼作手动重检——触发 host 现读注册表并重新应用，代理出问题时直接在头部拨一下即可。
- **设置页「代理配置」** 选择代理模式，编辑清单并查看生效地址和诊断结果。
- **传输策略** 通过 `installProxyFromEnvironment()` 同步环境变量、全局 dispatcher 和 DSH 路由策略。规则模式下，DSH 将请求交给本机转发服务，再按清单决定是否连接上游。
- **幂等内核**：`effKey` 相同只刷快照、绝不重装 dispatcher——读型 API 与轮询永不触发重组（修复过"每次拉都重装导致桌面卡顿"的根因）；「拉时现读」让页面看到的永远是新鲜事实而无需任何定时器。
- **干净卸载**：卸除时恢复 env / dispatcher / 策略，fire-and-forget 后台排空 keep-alive。

> 全部踩坑与设计决策见 [`docs/LESSONS.md`](docs/LESSONS.md)（必读），规格与验收清单见 [`docs/SPEC.md`](docs/SPEC.md)。

`2.0.4` 让面板复用宿主 `connection.requestRejection()`，支持已声明的可信域名与
反向代理，并执行宿主的 Origin、端口和凭据校验；没有 connection 时保留 loopback 同源围栏。
验证与恢复方式见 [兼容性记录](docs/COMPATIBILITY-20261028.md)。

`2.0.3` 已修复 [issue #2](https://github.com/yanglaofish/dsh-proxy-pro/issues/2) 中
`proxy_test` 无法返回结果的问题：补齐代理与直连徽标的 Schema 声明，保留原有诊断和严格字段检查。

## 使用

**会话顶部开关** 显示「代理 · 开 · 系统」或「代理 · 关」等状态。绿点表示开关已打开，红点表示已关闭。请在设置面板确认代理是否真正生效。关闭再打开会触发宿主重新读取系统代理并应用已保存的配置。

**设置 → 代理配置** ——

- **状态行（置顶）**：生效地址 + 原因说明；右侧开关立即响应，状态栏显示宿主确认的结果。
- **代理模式** 有系统代理、自定义地址、简单规则代理三个选项。原来的 `none` 仅用于读取旧配置。
- **自定义地址**支持 `http://host:port`、`https://host:port` 和 `host:port`。确认后点“应用配置”。
- **直连名单（NO_PROXY）** 在所有模式下都优先直连，选择 Windows 系统代理作为来源时还会合并系统例外。
- **路由诊断** 输入 HTTP 或 HTTPS 地址并点击「测试路由」。系统和自定义模式会同时探测代理和直连。简单规则模式只探测规则选中的出口，避免向上游发送清单外的网址。

**模型侧** —— 系统提示实时标注代理状态；四个工具：

- `proxy_status` — 查询当前状态：是否走代理、生效地址、NO_PROXY 名单、来源。
- `proxy_set` — 一键开/关整个运行时（改配置持久化并立即生效）。
- `proxy_test` 显示命中规则、直连原因和实际测试结果。
- `proxy_config` 可以单独修改开关、模式、代理来源、地址和两份清单。

## 配置字段

面板和 `proxy_config` 使用相同的设置。以下为插件配置示例。

```yaml
  enabled: false
  mode: rules          # system | custom | rules
  ruleSource: custom   # system | custom
  proxyRules: "github.com,*.github.com,*.githubusercontent.com"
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
│   │                         宿主准入和有效所有者身份校验
│   ├── client.js              客户端 bundle（__ModuleLoader__ 包装）
│   │   ├── ProxyHeaderButton   对话头部胶囊：配置驱动、点击切换、关→开重检
│   │   └── ProxyManagerPanel   设置页：状态行+开关、模式、自定义地址、直连名单、路由诊断
│   ├── proxy-core.js          纯逻辑层（零 DSH 依赖，可独立单测）
│   ├── rule-relay.js          本机规则转发服务
│   └── tool-schemas.js        dsh-tools 值 schema（编译前置校验）
├── cordis.patch.yml          bundle patch：挂载宿主侧插件行
├── test/
│   ├── proxy-core.test.mjs    代理逻辑与连通性诊断
│   ├── rules.test.mjs         代理清单与优先级
│   ├── rule-relay.test.mjs    真实本机转发、认证与切换
│   └── tool-schema.test.mjs   工具 schema 编译前置校验（真实编译器）
├── locale/                   中英文插件标题、简介与说明文档路径
├── README.md / README-en.md
└── package.json              bundle 清单、exports 与 dsh.client 声明
```

设置变化时重新计算代理、清单与直连名单。只有有效策略变化才重装 dispatcher，读取相同状态只刷新快照。规则模式下，DSH 底层的 `proxyRouteFor()` 可能返回本机转发地址。用户应通过插件的路由诊断查看最终线路。

### 关键模块

| 模块 | 职责 |
| --- | --- |
| `resolveProxyState / composeNoProxy` | 根据配置与选定来源推导生效代理和直连名单 |
| `parseProxyRules / ruleRoute` | 校验代理清单，按主机与端口决策，供实际转发与诊断共用 |
| `startRuleRelay` | 处理本机 HTTP 转发及 CONNECT 隧道，区分原始协议，隔离上游认证 |
| `makeSystemProxyReader` | 三次 `reg.exe` 查询（ProxyEnable / ProxyServer / ProxyOverride）解析为事实集 |
| `sync / requestSync / effKey` | 幂等应用：写 env + dispatcher + 策略只发生在有效状态真正变化时；合并并发触发 |
| `probeTarget / forceChannelProbe` | 支持按策略、强制代理和强制直连三种探测方式，识别 407 并提示检查代理凭据 |
| `denyIfUntrusted` | 按照宿主准入结果确认当前请求具有有效的所有者身份 |
| `useStatusOnce / useProxySettings` | 设置面板与顶部开关共用宿主配置快照，按需读取实际状态 |
| `useTranslation` | 通过 DSH 的 locale 服务订阅语言变化，已完成的诊断按结构化结果重新显示 |

### 数据流

**拉取（/status）**：client 拉取 → host `await requestSync()`（读注册表 → effKey 比较 → 未变仅刷快照，变了才重装）→ 返回最新 summarize 快照。无定时轮询。

**切换（/toggle、头部按钮、proxy_set）**：settings 更新 → host 钩子 requestSync → 现读注册表 + 重应用 → 快照更新；幂等保证同状态重复调用零开销。

**跟随（30s poll）**：仅在选择系统代理作为来源并启用时读注册表，事实变化才 requestSync（`systemFactsEqual` 比较含 http/https 单边变化）。

**排查（工具链路）**：`proxy_status` / `proxy_test` / `proxy_config` / `proxy_set` 的 execute 均先 `requestSync()`——模型排查时看到的永远是最新注册表事实与生效状态。

### 关键设计细节

- **幂等 sync（LESSONS §17）**：effKey 含 active / url / http / https / noProxy / reason / rules——https 单边变化也会触发重装，`HTTPS_PROXY` 真正切换；读型 API 与轮询永不触发无条件重装（旧版"每次拉都重装"是桌面卡顿根因）。
- **卸载不卡**：disposer 的 `agent.close()` 排空 keep-alive 可能阻塞数秒，卸除改为 fire-and-forget，让连接池后台排空。
- **面板访问控制**：路由声明 `auth: 'required'`。宿主检查 Host、Origin 和凭据，插件确认所有者身份仍然有效。
- **工具 schema 前置校验**：`test/tool-schema.test.mjs` 用真实 dsh-tools 编译器在应用启动前编译全部工具 schema——boot-time 崩溃类问题不再出现（LESSONS §15）。
- **依赖** 在 `peerDependencies` 声明 `undici` 的 `^8.0.0` 范围，使本地 `link:` 安装时的路由诊断使用 DSH 0.4 宿主副本。

## 开发

本地测试使用 Node.js 24（与发布 CI 一致）。多 profile 分别运行在独立进程中，
可以使用不同监听端口并共用同一个上游代理；每个页面只能向自己的 `host:port`
提交插件配置。此校验不影响代理端口、内网源或 `NO_PROXY`。

启动会在插件初始化完成前应用已保存的代理配置；默认关闭时不改动已有传输。
状态、系统提示和诊断提示会隐藏代理 URL 中的认证信息，连接参数及配置编辑框仍保留完整值。

```sh
# 安装隔离的真实运行时，运行完整测试与双进程验证
npm install --prefix .test-runtime --no-save @deepseek-ai/dsh@0.4.0-rc.2 react@18.3.1 react-dom@18.3.1 playwright
npm test
node scripts/verify-desktop-runtime.mjs .test-runtime
npm run test:browser
```

浏览器测试使用 Playwright 的 Chromium，或通过 `CHROME_PATH` 指定本机 Chrome 或 Edge。测试在独立页面中加载 DSH 的语言服务与 React，使用隔离的网络替身，检查 320 像素宽的面板、语言切换、表单保留和诊断结果。可用 `DSH_UI_RUNTIME` 指向已安装测试依赖的目录，用 `DSH_LOCALE_MODULE` 指向 DSH 的 `dsh-client-locale/lib/client.js`。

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
