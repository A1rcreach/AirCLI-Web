# 可访问性、国际化、插件边界与权限、构建、路由层与配置注册表

## 1. 可访问性（WCAG 2.2 AA）

- 对比度：文字 ≥ 4.5:1，非文字（焦点环、控件边界）≥ 3:1，详表见 dark-theme.md 第 6 节。状态永远“颜色 + 文字”。
- 焦点：全局 `:focus-visible` 双环（页面底色内圈 + 焦点色外圈）；输入框由外框承接焦点样式。
- 地标：nav（侧栏）、header（顶栏）、main（主区，“跳到主内容”）、带名称的 region（每个 ScrollRegion）、footer（状态栏）。
- 键盘：所有操作可用键盘完成；Radix 负责菜单、选择框、对话框的焦点管理与 Esc；命令面板是 combobox + listbox；按住确认支持按住空格 / 回车。
- 不可用原因：`aria-disabled` + `aria-describedby`（不是原生 disabled，原生 disabled 无法聚焦也读不出原因）。
- 动效：遵守 `prefers-reduced-motion`；按住确认的进度保持线性、时长不变。
- 语言：`<html lang>` 随界面语言切换。

## 2. 国际化（中文、英文）

- 文案表：`src/i18n/messages/zh-CN.ts` 是键的唯一来源，`en.ts` 的类型是 `Record<键, string>`，缺键编译不过；测试再检查键一致、值非空。
- 用法：`const { t } = useI18n(); t("status.version", { version })`，`{name}` 占位。没有引入 i18next，保持零依赖、可嵌入。
- 首次语言：存储优先，否则浏览器语言以 zh 开头用中文，其余英文；存 `localStorage["aircreach.locale"]`。
- 排版：中英混排不加手动空格；按钮、标签留出英文变长 30% 的余量；日期、数字用 `Intl`（业务阶段）。
- 例外：页面规划占位文案（manifest.sections）是双语对象，业务页实现时移进文案表。
- 服务端错误信息：控制服务返回 `AIR-*` 错误码、详情和请求 ID，前端按码翻译标题、原样显示详情并附请求 ID（与 CLI 的“本地化标题（码）：详情”同一口径）。

## 3. 插件 iframe 边界与权限

后端没有实现插件模块（`plugin.*` op），也不在当前计划里；本节是将来做插件时的设计（后端部分见服务抽象计划 §5.6.4“插件权限与安全”，调研见 aircli-notes/research-plugin-permissions.md），网页现在没有插件页和插件管理（决定 48）。插件能力采用开发者声明、安装者逐项授予的权限清单模型：是否接受风险由用户决定，不做一刀切的封禁；但没声明、没授予的能力一律没有。

- 基线（任何插件都一样）：插件页面在主区内的 `<iframe sandbox="allow-scripts">` 中运行，永远不给 allow-same-origin 和 allow-top-navigation；插件拿不到主应用的 Cookie、存储和 DOM，也不能改顶层地址。插件资源由控制服务同源提供（`/plugin-assets/<id>/`）。插件包只含清单、静态文件和签名，安装不执行任何代码。
- 可声明的权限（写在插件清单文件里）：

| 权限 | 授予后得到什么 | 安装时显示的风险说明（宿主生成） |
| --- | --- | --- |
| `sandbox.forms` | iframe 加上 allow-forms；表单只能提交到已授予的 connect origin（form-action） | 插件可以提交表单，可能把你填写的内容发往插件指定的地址 |
| `sandbox.popups` | iframe 加上 allow-popups | 插件可以打开新窗口或标签页，可能用于钓鱼页面；弹出的窗口不受插件的内容安全策略约束（高风险） |
| `origins`：每条 {origin, kinds, reason} | 该 origin 按用途进入 CSP：connect → connect-src，frame → frame-src，media → img-src / media-src / font-src | 插件可以从这个地址加载内容、向它发送数据；逐个 origin 列出（带 connect 或 frame 的为高风险） |
| `inspector` | 插件可以在详情面板挂载一个视图 | 插件可以在详情面板显示内容，和主区同时可见 |

- 外部来源必须写具体 origin（https 或 wss，本机回环可用 http，例如 `https://status.example.com`），不允许通配符和路径；每条必须写 reason。清单不合法时安装直接失败并显示原因。风险说明由宿主按权限类型生成，插件改不了；开发者的 reason 在下方单独标为“开发者说明”。
- CSP 固定下限：`default-src 'none'`；script-src、style-src 只有 `'self'`（插件不能加载远程脚本）；img-src、font-src 为 `'self'` 加已生效的 media origin；connect-src、frame-src、form-action 只含已生效的对应 origin，否则 `'none'`。
- 有效权限 = 已授予 ∩ 管理员全局允许（system 项 plugin.allow_forms、plugin.allow_popups、plugin.allow_external_origins、plugin.allow_inspector，见第 6 节）∩ 当前版本声明。宿主只按有效权限生成 sandbox、CSP 和详情面板挂载；有效权限一变就重建并重载 iframe。全局禁止的类别在对话框里显示为“管理员已全局禁止”，不可授予；已授予的同类项立即失效，重新允许后恢复。
- 安装、升级、回滚是同一个流程（后端 `plugin.install`，先 dry_run 拿到清单或差异）：
  - 首装：列出全部权限，由安装者（有插件安装权限的账号）逐项授予或拒绝，没有默认勾选；授予按住确认，拒绝点击确认。
  - 升级：只要求决定“新增”的项（新的权限、新的 origin、已授予 origin 多出的用途）；新版本不再声明的项列为“将收回”，启用时自动删除，不需要授予；不变的项折叠显示，沿用原决定。新增项没决定完之前，新版本处于“待授予”，旧版本照常运行，通知中心发一条提醒（这条提醒不受个人偏好影响）。
  - 回滚：重装保留的上一版本，走同样的差异。没有自动更新，版本只在管理员操作时改变。
  - 以后想补授当初拒绝的项，在插件详情的“权限”标签里授予，同一个授予操作；插件内不弹运行时权限申请。插件可以经 postMessage 读取自己的有效权限，据此降级并提示去详情页申请。
- 撤销与停用：每项（包括单个 origin）可随时撤销，也可“撤销全部权限”；“停用”立即卸载 iframe、拒绝它的代理请求，保留权限决定；“卸载”删除版本文件、权限决定和插件存储。撤销和停用是点击确认（收紧要快），卸载按住确认。
- 来源控制：插件包必须签名，插件 ID 在首装时绑定签名者，之后的版本必须由同一签名者签名；首次出现的签名者在安装对话框里标出。管理员可用允许 / 封禁规则（system 项 plugin.rules，按签名者、插件 ID 或 ID@版本）限制安装，被规则拦下的已装插件立即停用并显示原因。包文件按哈希核对，不一致立即停用。
- 插件存储：iframe 没有浏览器存储，宿主经 postMessage 提供按（插件, 账号）隔离的键值存储，每个插件每个账号 1 MiB。
- 审计：授予、拒绝、撤销、安装、升级、回滚、停用、启用、卸载都记入审计：谁、哪个插件、哪个版本和包哈希、哪项权限（含 origin 与用途）、结果。插件详情的“历史”标签就是按插件过滤的审计列表，不另存一份。
- 通信只走 `postMessage`，宿主校验 `event.source` 与消息结构；消息协议不带版本号，兼容性只看接口指纹（下一条）。插件内部导航只经 postMessage 通知宿主（宿主校验是相对路径），由宿主更新地址，浏览器前进后退由宿主历史统一管理。
- 接口契约用指纹校验：插件清单声明它依赖的宿主接口指纹（接口定义的哈希），宿主启动插件前比对，不一致拒绝加载并显示原因。
- 插件发起的任何写操作都经宿主代理到控制服务，用当前账号的权限判定、走同样的两档确认、进同样的审计，审计里标注来源插件和版本；插件停用或版本未启用时一律拒绝。
- 主题与语言：宿主把当前 token 值（解析后的 CSS 变量）与 locale 通过 postMessage 推给插件，插件可以选择使用；宿主的 CSS 不注入 iframe。
- 外框不变：插件不能改侧栏、顶栏、状态栏。

## 4. 构建与嵌入

- `vite build` 输出 `dist/`，`base: "/"`；Go 侧 `embed` 后由控制服务静态托管。
- 路由用浏览器 history（不用 hash）。控制服务网页只挂在站点根路径（网关站点路由 `/=console`），不存在任意前缀；URL 干净，深链可以直接写进 CLI 输出、通知正文和审计详情；`#` 留给页面内锚点；OIDC 登录回跳用普通路径。
- 控制服务的回退规则：GET / HEAD、路径不在 `/api/`、`/assets/`、`/plugin-assets/` 之下、且 Accept 含 `text/html` 时，返回嵌入的 index.html（`Cache-Control: no-store`）；`/assets/*` 文件名带内容哈希，`Cache-Control: public, max-age=31536000, immutable`；其余未知路径一律 404。
- 字体、图标、样式全部打包，没有任何外部请求，也不依赖系统字体。字体在二进制里合计约 10.5 MB，浏览器按 unicode-range 只下载用到的分片（见 brand.md 第 5 节）。
- 拆包：路由插件的 autoCodeSplitting 打开，每个模块一个块，设计样张单独一块；主包体积由构建检查把关（现在约 485 KB，gzip 约 156 KB）。

## 5. 路由层

路由库是 TanStack Router（`@tanstack/react-router`，文件式路由，由 `@tanstack/router-plugin` 的 Vite 插件生成类型安全的路由树）。路由层是一个独立模块 `src/routing/`，对应用其他部分只暴露自己的接口；app-shell、组件和功能模块只依赖这套接口，以后换成 React Router 只改 `src/routing/`。

```
src/routing/
  index.ts             唯一出口：RoutePath、RouteParams、RouteSearch、AppLink、useNavigation、useCurrentRoute、useIsActive、isPathActive、buildHref、hardNavigate、scrollRestorationProps
  paths.ts             RoutePath：生成路由树里所有可跳转路径（FileRoutesByTo 的键）的联合类型
  RouterHost.tsx       创建路由器（浏览器 history，scrollRestoration，全局错误边界）并挂载；只在 main.tsx 用
  error-boundary.tsx   RouteErrorBoundary：路由器的 defaultErrorComponent，渲染 app/ErrorPage（细节、请求 ID、重试 = 重置边界并重新加载）
  dev-routes.tsx       withDevRoutes()：只在开发模式挂载的路由（设计样张），生产构建里整个模块被摇掉
  AppLink.tsx          <AppLink to params search exact>：受类型检查的链接，当前项带 aria-current="page"
  navigation.ts        useNavigation()：navigate({ to, params, search, replace })、back()；useCurrentRoute()（pathname、href）；useIsActive(path, { exact })
  hard-navigate.ts     hardNavigate(href)：整页跳转，只在会话变化（登录成功、退出登录）时用
  deep-link.ts         buildHref({ to, params, search })：纯函数，生成深链（CLI、通知、审计详情用同一个格式）
  scroll.ts            scrollRestorationProps(id)：ScrollRegion 的 restorationId 转成路由器认识的属性
  testing.tsx          createTestRouterElement：测试用内存 history 路由器（只给 src/testing 用）
  vite.ts              routingVitePlugin()：文件式路由插件配置；vite.config.ts 只经这里接入
  boundary.test.ts     架构测试：路由库只在本目录、没有 react-router 依赖、清单路径都在路由树里、lint 反例被拦
  routes/              文件式路由（TanStack 约定；$ 为参数，_shell 为无路径布局）；routeTree.gen.ts 由插件生成并提交
```

读取与列表（各业务页共用，一件事一套）：`src/primitive/async` 的 useResource（依赖变化或 reload 时重读，旧请求取消，刷新期间保留旧数据）；`src/components/composite` 的 ResourceView（加载骨架、失败说明与重试、成功渲染）、ErrorCallout（错误页与页内失败共用）、InlineError（业务拒绝的页内说明，见下）、DataTable（吸顶表头、可点选行）、Fields（键值列表）、HashText（长哈希缩写）、TabLinks（每段一个地址的分段导航）；时间格式在 `src/i18n/format.ts`。各业务模块的数据源都按“source.ts 接口 +控制服务实现 + *-source-context 注入 + testing.ts 替身”组织，只在 app/sources.ts 创建。页面级测试用 `renderRoute(path)`（整棵真实路由树）。

接口契约（后端 modules.md 第 14.1 节，A-2 3aa5187、W-1 2c9a3f5）：`src/contract/contract.ts` 是后端生成的契约，`npm run contract:sync [-- <提交>]` 从后端仓库的某个提交（默认 HEAD，读提交不读工作区）复制，复制前核对同一提交里 `contract.json` 的 sha256 等于文件里的指纹。运行时只用它的 `fingerprint`：
- 传输层每个请求（op、登录、登出、`GET /api/contract`）都带 `X-AirCreach-Contract: <指纹>`；后端只对已登录的网页请求核对，其余请求带着也无妨。
- 应用最外层是契约门（`src/app/ContractGate.tsx`，状态来自 `src/control/contract-guard.ts`）：打开页面先 `GET /api/contract`，一致才渲染应用（设置、权限这些会发 op 的 Provider 都在门里面）；不一致整页说明“网页和控制服务的版本不一致”、列出两边指纹、只给“刷新页面”，一个 op 都不发；连不上时说明原因并可重试。用着时任一请求得到 409 `AIR-CONTRACT`（升级后还开着旧页面），应用保持原样但 inert，上面盖同样的说明，再去问一次控制服务现在的指纹填进去。门在设置与 i18n 外面：应用没起来时按设置缓存里的 `ui.theme` / `ui.locale`（没有缓存按默认与浏览器语言）显示。
- 错误信封（B-1 起）：`{"error":{"code","message","request_id"}}`，传输层原样给出 `CtlError.code` / `message` / `requestId`，一律按 `code` 判断，不再匹配消息文字；契约不一致是 `AIR-CONTRACT`（409）。业务拒绝（收养被拒、重名、参数不合法……）用 `src/components/composite/InlineError` 就地显示：按码翻译的标题、后端的原话、一行“码 · 请求 ID”（连不上时只写离线说明）；整页的通用错误框只留给读取失败这类本页没法继续的情况。需要报给运维的地方（登录、动作失败的提示）同样带请求 ID。
- `GET /api/contract`（B-1 起）带 ETag 和 `Cache-Control: no-cache`，指纹没变时回 304；前端不再自己缓存或合并请求，契约门每次都发一个请求，重复验证交给浏览器的标准缓存（fetch 透明处理 304）。
- 运行时事件（B-1 起）：`src/control/events.ts` 是 `GET /api/events`（SSE）的唯一封装，页面里不直接 `new EventSource`。消息的 `id` 是 seq、`data` 是 `api.Event` JSON（`{seq, ts, source?, kind, subject, data}`，`data` 是 kind 自己约定的 JSON 文本）；契约指纹放在 `?contract=`（EventSource 带不了请求头）；断线续传靠 `Last-Event-ID`（浏览器自己重连时带）或 `?since=`（我们自己重建连接时带，后端最多补 1000 条）；后端每 25 秒一行注释保活。流打开之前的拒绝（401、409 AIR-CONTRACT）仍是 JSON 信封，但 EventSource 看不到状态码，只看到连接被关：这时用 `identity.whoami` 探一下，让会话与契约门按各自的路径处理（401 跳登录、AIR-CONTRACT 盖说明），再按 1 秒起翻倍、最多 30 秒的退避重建。第一个订阅者出现时打开，最后一个走了就关；同一 seq 只送一次。`src/events/`：EventStreamContext（装配点注入，整个应用一条流）、`useEvents(handler)`、`useEventStatus()`、`EventStatusHint`（只在断线重连时显示的一行小字）、testing.ts 的替身（`emit` / `setStatus`）。
- 构建：`src/control/vite.ts` 的插件在产物根目录写 `contract-fingerprint.txt`（64 位十六进制指纹加换行），后端 `tools/websync` 同步前比对；`scripts/check-dist.mjs` 核对它等于 `src/contract/contract.ts` 的指纹。

- 会话通道（S7 起）：`src/control/session.ts` 是网页里 WebSocket 的唯一封装（页面里不直接 `new WebSocket`），承载流式的会话 op（现在只有 `service.ext.docker.exec`）。地址是同源的 `ws(s)://<主机>` + 契约常量 `SessionChannelPath`，子协议是契约常量 `SessionProtocol`；会话 cookie 由浏览器带上，别的头带不了，所以确认令牌（`<档位>:<op>`，档位与确认头同样来自权限快照）和契约指纹放在第一条消息（会话请求）里。之后的消息都是 `session.input`：`data` 是 base64 的原始字节（一条最多 32 KiB，超过就分块），`rows`+`cols` 是调整大小，`eof` 关闭标准输入。服务端每条消息是一个 `api.Response`：`more:true` 是中间帧，`more:false` 是最终响应（成功的 result 或带 `AIR-*` 码的 error）。关闭码 1000 表示最后一条就是最终响应；1008 / 1002 / 1003 / 1007 / 1009 的 reason 是消息目录键（`reason.session.*`），按契约 messages 本地化；1006 是被拒或断网（可能是升级前的 401 / 403 / 400），和 1008 一样先用 `identity.whoami` 探一下，让会话与契约门按平常的路径处理。一条连接一个会话，断了就结束，不重连接回；重连是新会话，要重新确认。数据源只在应用装配点创建这条通道，传给服务数据源（`terminal()`）。

会话（`src/session/`）：source.ts（SessionSource：login、logout、onSignedOut，以及登录会话的 sessions / revoke（`identity.session.list` / `revoke`）；唯一实现经传输层的 `POST /api/login`、`/api/logout`，任一响应 401 即会话失效）、session-context.ts（由应用装配点注入）、redirect.ts（safeRedirect、parseLoginSearch：回跳只接受站内路径）、useSignedOutRedirect.ts（外框挂一次：失效时带 `?redirect=<当前地址>` 软跳到 /login）、AccountMenu.tsx（顶栏头像：账号、角色、退出登录）、testing.ts。登录页本身在 `src/modules/login/`（不进导航清单）。登录成功与退出登录都整页跳转：权限快照、设置、收件箱等状态按身份缓存，整页重建是唯一的重置方式。 SessionList.tsx（登录会话列表与“结束会话”，设置页“我的登录会话”和身份页账号详情共用）。

- 定义路由：路由结构的唯一来源是 `src/routing/routes/`。路由文件只做装配：从功能模块引入页面组件和搜索参数解析函数，接上 TanStack 的 `createFileRoute`。
- 搜索参数：每个功能模块在自己目录里写纯函数 `parseXxxSearch(raw: Record<string, unknown>): XxxSearch`（手写校验，不引入 zod；非法值按默认值处理，不报错），路由文件把它交给 `validateSearch`。模块代码里没有任何路由库的类型。
- 导航与匹配：侧栏、面包屑、命令面板、列表行都只用 `AppLink`、`useNavigation`、`useCurrentRoute`、`useIsActive`。
- 模块清单（manifest）不定义路由，只引用 `RoutePath` 里的路径，继续作为导航、命令面板、面包屑的元数据来源。
- 滚动恢复：路由器打开 scrollRestoration，按滚动区缓存位置；`ScrollRegion` 的 `restorationId` 属性由 `src/routing` 转成 TanStack 需要的属性，组件本身不知道路由库。
- 强制：ESLint `no-restricted-imports` 在 `src/routing/**` 以外禁止 `@tanstack/react-router`、`@tanstack/router-*`，全仓禁止 `react-router`。另有一个测试扫描 `src/`，发现 `src/routing/` 以外引用了路由库就失败；还检查每个模块清单的路径都在生成的路由树里。
- 测试：组件测试用 `src/testing/` 里的 `renderWithProviders`（错误边界与线上相同），它内部用 `createMemoryHistory`，测试代码同样不直接引用路由库。
- 换库的代价：要重写 `src/routing/` 的实现和 `routes/` 下的装配文件；接口、功能模块、app-shell 和组件不动。

## 6. 配置注册表与设置面板

现状：后端 C-1（044f1de）已交付 `setting.*` 整组（目录、读、自助操作、system 值、管理员锁定）、`system.config.show` 与预置模板提示（`access.template.*`）；设置面板的唯一数据来源是 `setting.*`，旧的 `system.settings.show/set` 已删除，前端没有第二套。后端 A-1（d01e929）补齐了确认方式、两键跳转与插件模块的 9 个键，目录现有 40 项（account 30 项：ui 16、notify 2、service 5、audit 2、cert / identity / gateway 各 1 个列表、plugin 2；system 10 项：identity 3、reconcile 1、cert 1、plugin 5）；其中 3 项前端用不上，不显示（6.6“前端不显示的键”）。

定稿见服务抽象计划 §5.6.2“前端配置注册表与用户设置”，调研与逐项理由见 aircli-notes/research-frontend-settings.md。采用“注册加聚合”：配置项只在后端声明，前端模块只登记展示提示，配置面板只读“目录 + 提示”，按作用范围与类别聚合渲染，不认识具体模块。增删模块不改面板。

实现位置：`src/settings/`——catalog.ts（SettingKey、SettingDesc 等目录类型）、source.ts（数据源接口 SettingSource）、control-source.ts（唯一实现：setting.* op）、testing.ts（测试替身，行为与服务端规则一致）、resolve.ts（取值顺序与校验，纯函数）、hints.ts（SettingHint、收集与目录比对、默认控件）、cache.ts（唯一缓存键）、store.ts（缓存优先、服务端校对、乐观更新与回滚）、SettingsProvider / settings-context（useSettingValue、useSetSetting 等）、SettingsPanel.tsx；各模块的提示在 `src/modules/<模块>/settings.ts`，由 `src/modules/registry.ts` 的 SETTING_HINTS 汇总后交给 AppProviders。主题（ui.theme）、语言（ui.locale）、提示延迟（ui.tooltip_delay_ms）、按住时长（ui.confirm_hold_ms，经 ActionButton）已经读设置。

### 6.1 目录归后端

- 每个控制服务模块实现可选接口 `Configurer`（`Settings() setting.Set`），声明自己的配置项：键（`<owner>.<name>`）、作用范围（account / system）、类型（int / bool / enum / list）、范围或取值、默认值、类别、顺序、是否安全相关、管理员可否锁定（Lockable）、可否设下限（Floor）、system 项是否下发给所有账号（Public）。组合根汇总成 `setting.Registry`，启动时校验，失败即不启动。
- 文案也在后端：internal/i18n 的 `setting.<key>.title` / `.help` / `.v.<值>` 与 `setting.category.<类别>`，随目录（`setting.catalog`）下发中英文本，CLI 用同一份。前端提示不带文案，后端新增一项时前端不用补任何东西也能用默认控件渲染。
- 原先的 5 个运行时设置现在由 identity、reconcile、cert 各自声明为 system 项（经 `setting.system.set` 修改）；`system.settings.set` 已删除，`system.settings.show` 去掉可修改部分后成为 `system.config.show`。/system 页读 `system.config.show`，只读显示配置文件的设置与内部通道证书代次，不列运行时设置、不接写入口，可改的项只在设置面板里改。同一件事只留一套机制。
- Public：只有标了 Public 的 system 项经 `setting.show` 的 `system_effective` 下发给所有登录账号（后端目录现在还没有 Public 项：它们是插件的四个全局开关，随插件模块声明，非管理员的插件页要能说明“为什么这个能力不可用”）；其余 system 项只经 `setting.system.show` 给管理员。

### 6.2 前端只登记展示提示

- 每个前端模块可在 `src/modules/<模块>/settings.ts` 导出 `SettingHint` 数组：`{ key, control?, format? }`，纯数据，不含组件、不含文案。`key` 的类型是目录键的联合 `SettingKey`，写错编译不过；开发构建里登记了目录没有的键直接报错，正式构建忽略并记一条控制台警告。
- 没有提示的项按类型选控件：bool → 开关；enum ≤ 4 项 → 分段控件，否则下拉；int → 滑块；list → 多选清单。目录里有、但没有任何模块登记提示的键照样显示，不会丢。
- 前端的范围检查只为即时提示，最终以服务端结果为准。

### 6.3 取值、缓存与同步

- 取值顺序：account 项为管理员锁定（锁定值，或下限）> 用户值 > 默认值；system 项为系统值 > 默认值。用户值低于下限时按下限生效（不改写用户存的值，取消下限后恢复）；新写入低于下限被拒，面板写明原因。
- 本地缓存只有一个键 `localStorage["aircreach.settings"]`：{account, catalog_digest, catalog, revision, effective, system_effective}。它只用于首屏与离线，不算一层：启动先用缓存渲染（主题、语言、密度、字号首帧就对），再并行请求 `setting.catalog`（带缓存 digest）与 `setting.show` 校对，不一致时以服务端为准，整体替换，不合并、不弹提示。账号与缓存不同则丢弃缓存。
- 修改：乐观更新界面并调用 `setting.set`，成功后重新读 `setting.show` 覆盖（写的结果只带 revision 与 effective，而面板要的是自己设过的值与策略，所以以 show 为准；有效值前端按取值顺序自己算）；失败回滚并用 Toast 显示 AIR-* 原因。窗口重新获得焦点、重连控制服务或 revision 落后时重新校对；同一浏览器的其他标签页经 storage 事件同步缓存。
- 离线：显示缓存值，所有修改控件 aria-disabled，原因“控制服务未连接，暂时无法保存”。
- 主题与语言的状态由设置模块提供（`ui.theme`、`ui.locale`），theme、i18n 不读写 localStorage。

### 6.4 op（前缀 setting.，全部经 dispatcher 进审计）

下表是后端 044f1de 交付的 op（@setting.show@ 的 @effective@ 前端不直接用，见 6.3；管理员锁定的 @updated_at@ 是 Unix 秒）。

| op | 类别 | 效果 | 确认档 | 参数 → 结果 |
| --- | --- | --- | --- | --- |
| setting.catalog | self | 读 | none | {digest?} → {digest, unchanged, items?, categories?} |
| setting.show | self | 读 | none | {} → {account, catalog_digest, revision, values, locks, effective, system_effective} |
| setting.set | self | 自助操作 | none | {key, value} → {revision, effective}；只接受 account 项，被锁或低于下限 → AIR-INVALID；没有账号的调用者（本机 root）→ AIR-INVALID |
| setting.reset | self | 自助操作 | none | {keys[]}（空 = 全部）→ {revision, effective} |
| setting.system.show | admin-only | 读 | none | {items:[{key, current, default, updated_by?, updated_at?}]}；范围与文案取自目录 |
| setting.system.set | admin-only | 写 | critical | {key, value} → 该项的 {key, current, default, updated_by, updated_at} |
| setting.lock.set | admin-only | 写 | critical | {key, lock?, floor?} → {key, lock?, floor?, updated_by, updated_at}；只对 lockable / floor 的项 |
| setting.lock.clear | admin-only | 写 | critical | {key} → 删除锁定；该项没有锁定 → AIR-NOT-FOUND |
| system.config.show | admin-only | 读 | none | {agent, control, channels}：主机代理与控制服务的配置文件设置、内部通道证书代次，不含密钥材料 |

- 设置只经 `setting.*` 写，`system.config.show` 只读配置文件设置。全部 `setting.*` 调用都进控制服务审计。
- 自助操作（self_service）：后端 `module.Effect` 增加第三个值，表示只改调用者自己的界面设置或阅读状态：不需要确认档，不受只读模式影响，照常授权与审计。`notify.read` / `notify.unread` / `notify.read_all` 同批改为自助操作。所以改主题、标已读都不弹确认气泡，只读模式下也能改。

### 6.5 按住确认时长（ui.confirm_hold_ms）

- account 项，int，800–3000 毫秒，步长 100，默认 1200，安全相关。管理员可用 `setting.lock.set` 锁定成固定值或设下限（800–3000）。
- 要不要确认、用哪一档由操作表（`Spec.Confirm`）决定，配置只决定 critical 档用手势 hold 时按多久；standard 档没有时长。
- 减少动效时时长不变，进度条保持线性，并显示剩余秒数文字。键盘按住空格或回车，时长相同。
- 它防误触，不是安全边界（账号本人可以改前端或直接调 op）；安全边界是授权与审计。面板里放一个“试一下”的按住按钮，不触发任何操作。

### 6.6 键名表

account 作用范围（每个账号自己的值，存服务端，本地缓存）：

| 键 | 类型与取值 | 默认 | 类别 | 安全 | 管理员约束 |
| --- | --- | --- | --- | --- | --- |
| ui.theme | enum system / dark / light / glass（system 跟随系统深浅色偏好） | dark | appearance | 否 | — |
| ui.density | enum comfortable / compact | comfortable | appearance | 否 | — |
| ui.font_scale | int 90–125，步长 5（百分比） | 100 | appearance | 否 | — |
| ui.motion | enum system / reduce | system | appearance | 否 | — |
| ui.locale | enum auto / zh-CN / en | auto | locale | 否 | — |
| ui.time_zone | enum local / UTC | local | locale | 否 | 可锁定 |
| ui.time_format | enum locale / iso | locale | locale | 否 | 可锁定 |
| ui.time_relative | bool | true | locale | 否 | — |
| ui.byte_unit | enum iec / si | iec | locale | 否 | — |
| ui.confirm_method | enum hold / type | hold | interaction | 是 | 可锁定 |
| ui.confirm_hold_ms | int 800–3000，步长 100 | 1200 | interaction | 是 | 可锁定、可设下限 |
| ui.tooltip_delay_ms | int 0–1500，步长 100 | 300 | interaction | 否 | — |
| ui.toast_duration_ms | int 3000–15000，步长 1000 | 5000 | interaction | 否 | — |
| ui.shortcuts_go_to | list，元素形如 `g s=services`（按键序列=模块 id；目录带 pattern `[a-z0-9]( [a-z0-9]){0,2}=[a-z][a-z0-9_-]{0,31}`，≤ 50） | 空 | interaction | 否 | — |
| ui.sidebar_collapsed | bool | false | layout | 否 | — |
| ui.inspector_open | bool | false | layout | 否 | — |
| notify.toast_min_severity（前端不显示） | enum off / error / warning / info | warning | notifications | 否 | — |
| notify.desktop（前端不显示） | bool | false | notifications | 否 | — |
| service.columns（前端不显示） | list ⊆ name / phase / runtime / enabled / changed_at / drift，≤ 6 | 全部 | lists | 否 | — |
| service.list_width | int 280–640，步长 20（像素） | 360 | layout | 否 | — |
| service.logs_tail | enum 100 / 500 / 1000 / 2000 | 500 | lists | 否 | — |
| service.logs_timestamps | bool | true | lists | 否 | — |
| service.logs_wrap | bool | false | lists | 否 | — |
| audit.columns | list ⊆ time / account / entry / op / target / result / request_id | 全部 | lists | 否 | — |
| audit.default_range | enum 1h / 24h / 7d / 30d | 24h | lists | 否 | — |
| cert.columns | list ⊆ name / kind / domains / issuer / not_after / source | 全部 | lists | 否 | — |
| identity.columns | list ⊆ name / roles / host / totp / disabled / locked_until / created_at | 全部 | lists | 否 | — |
| gateway.columns | list ⊆ name / domain / upstream / cert | 全部 | lists | 否 | — |
| plugin.risk_detail | enum summary / full | full | plugins | 否 | — |
| plugin.notify_events | list ⊆ installed / updated / permission_changed / globally_disabled | 全部 | plugins | 否 | — |


前端不显示的键：目录里有、前端没有任何地方用得上的键不进 `SETTING_KEYS`，面板不显示它们，代码也不读它们。现在有 3 个：`notify.toast_min_severity` 与 `notify.desktop`（通知只在窗口获得焦点和授权修订变化时刷新，没有推送，弹提示条和桌面通知都没有触发时机）、`service.columns`（服务列表是卡片行而不是表格，ServiceInfo 也没有 `changed_at`，没有可配的列）。服务页用上的 4 个 `service.*` 键：`service.list_width`（分隔条拖动时写，提示格式为像素）、`service.logs_tail`（日志第一页的行数，日志工具条也写它）、`service.logs_timestamps` 与 `service.logs_wrap`（日志工具条的两个开关）；`ui.byte_unit` 用在服务资源页的内存、磁盘与网络字节量。对应的功能做出来时再把键加回 `SETTING_KEYS`，同时加上用处和测试。其余的键与后端 d01e929 的目录逐项一致，目录项的 `pattern`（list 项每个元素要整串匹配的正则）前端也按它做即时校验。

界面偏好的落点（每个键只有一个读取处）：`ui.font_scale` 与 `ui.density` 由 `src/theme/AppearanceEffects.tsx` 设到 `<html>`——`--font-scale` 缩放全部字号令牌（`text-*` 工具类都映射到令牌，不再写 `text-[Npx]`），`data-density="compact"` 收紧表格行的上下内边距（`--row-py`）；`ui.time_zone`、`ui.time_format`、`ui.time_relative` 由 `I18nProvider` 读成 `useI18n().format`（`src/i18n/format.ts` 的 `Formatter`），页面不再自己调 `toLocaleString`；列表里的单个时间用 `<Time>`（相对时间，悬停是精确时间，关闭相对时间则直接给精确时间），详情与对话框里要精确值时用 `format.dateTime`，“多久之后 / 之前”的语句用 `format.relative`；`ui.toast_duration_ms` 由 `ToastProvider` 读（危险类仍不自动消失）；`ui.sidebar_collapsed` 与 `ui.inspector_open` 是外框的初始状态，设置第一次可用时应用一次（`AppFrame` 的 `LayoutDefaults`），之后本次会话里的开合不再被覆盖。

列表类设置的落点：四个列配置（`audit.columns`、`cert.columns`、`identity.columns`、`gateway.columns`）在各自的表格页读，取值就是列的 key，由 `pickColumns`（`src/components/composite/columns.ts`）挑列并排序，取值表里这一页拿不到数据的列（审计的 `target`、证书的 `kind`）略过，一列都挑不出时显示全部；设置面板用 `ordered-checklist` 控件（显示 / 隐藏与上下移）编辑，提示登记在各模块的 `settings.ts`。映射：证书页 `not_after` 列同时带到期徽标（没有单独的状态列）；账号页 `disabled` 列是账号状态徽标、`locked_until` 列是锁定到期时刻；站点页 `domain` 是域名、`upstream` 是“路径 → 上游”。`audit.default_range` 是审计页没有地址参数时的时间范围。

system 作用范围（全系统一个值，只有管理员能改，经 `setting.system.set`，按住确认）：

| 键 | 类型与取值 | 默认 | 类别 | 安全 | Public | 声明模块 |
| --- | --- | --- | --- | --- | --- | --- |
| identity.oidc.rotation_grace_seconds | int 60–86400 | 600 | security | 是 | 否 | identity |
| identity.login.max_failures | int 3–20 | 5 | security | 是 | 否 | identity |
| identity.login.lock_seconds | int 60–86400 | 900 | security | 是 | 否 | identity |
| reconcile.fallback_seconds | int 60–86400 | 600 | operations | 否 | 否 | reconcile |
| cert.notice_days | int 1–90 | 21 | operations | 否 | 否 | cert |
| discovery.docker.mode | enum auto / suggest / off | auto | operations | 否 | 否 | discovery |
| discovery.docker.stable_seconds | int 0–3600 | 60 | operations | 否 | 否 | discovery |
| discovery.docker.exclude_names | list，名字通配（字母数字与 `_ . * ? [ ] -`，最多 100 条） | 空 | operations | 否 | 否 | discovery |
| discovery.docker.include_stopped | bool | true | operations | 否 | 否 | discovery |
| discovery.docker.gc_grace_minutes | int 1–10080 | 60 | operations | 否 | 否 | discovery |
| discovery.docker.cadence_seconds | int 5–3600 | 30 | operations | 否 | 否 | discovery |
| monitor.collect.default_interval_seconds | int 5–3600，步长 5 | 60 | operations | 否 | 否 | monitoring |
| monitor.collect.min_interval_seconds | int 5–300，步长 5 | 10 | operations | 否 | 否 | monitoring |
| monitor.collect.retention_days | int 1–90 | 7 | operations | 否 | 否 | monitoring |
| plugin.allow_forms | bool | true | plugins | 是 | 是 | plugin |
| plugin.allow_popups | bool | true | plugins | 是 | 是 | plugin |
| plugin.allow_external_origins | bool | true | plugins | 是 | 是 | plugin |
| plugin.allow_inspector | bool | true | plugins | 是 | 是 | plugin |
| plugin.rules | list，每条 allow 或 block，匹配 `signer:<指纹>`、`<插件 ID>` 或 `<插件 ID>@<版本>` | 空 | plugins | 是 | 否 | plugin |

- plugin.rules：没有 allow 条目时默认允许、只拦 block；出现 allow 条目即为允许清单模式；更具体的条目优先（ID@版本 > ID > 签名者）。`plugin.install`、`plugin.permission.grant`、`plugin.enable` 时检查；规则变更后当前版本被拦的已装插件立即停用（原因 rule）。
- 规则：筛选、排序、分组、日志参数的当前值只在 URL 搜索参数里；配置只在 URL 没带该参数时提供缺省。
- 个人偏好只能调整安全提示的呈现，不能关掉：高风险权限始终完整展开，新版本新增权限待授予的提示始终发送。

### 6.7 不进配置

不可读模块的显示方式（固定：导航项始终显示，禁用、不可点击，悬停或聚焦显示原因）、操作的确认档、只读模式（部署配置 `web.read_only`，在 /system 显示）、会话超时、日志轮询间隔、全局自动刷新间隔、改键、每页条数、危险类 Toast 自动消失、关闭插件安全提示、命令面板最近访问。

### 6.8 面板在 app-shell 里的位置

- 路由 `/settings/$category`：类别来自目录，`/settings` 重定向到第一个可见类别（一般是 `/settings/appearance`）；同名的系统类别用 `?scope=system` 区分。未知类别显示“没有这个类别”。
- 左侧类别列表分“个人”（account 类别：外观、语言与时间、确认与交互、通知、列表与日志、布局、插件）与“系统”（system 类别：登录与令牌、调和与证书、插件）两组，类别内按 order 排序。非管理员看到的“系统”类别禁用、不可点击，悬停或聚焦显示所需权限。Public 的 system 项在“个人 → 插件”底部只读显示，说明哪些能力被全局禁止。
- 每项一行：标题、说明、控件、默认值、“恢复默认”。account 项改动立即保存（滑块松手提交），没有页面级保存按钮；system 项与策略的修改用按住确认。system 项每行显示修改人与时间；管理员在 account 项旁边多一个“策略”入口（锁定或下限）。
- 锁定项显示锁形图标，悬停或聚焦显示原因（锁定值、修改人、时间），控件 aria-disabled；有下限时低于下限的刻度不可选，并写“管理员要求至少 1.5 秒”；用户值被下限抬高时提示当前按下限生效。
- 入口：侧栏“系统”分组的“设置”、顶栏账号菜单、命令面板、快捷键 Ctrl/⌘+,。只读的配置文件设置与内部通道证书代次在 `/system`；运行时状态与引导在 `/runtimes/$kind`，它们不是配置项，不进 `/settings`。

## 7. 权限消费模块（已定稿并实现）

前端怎样消费后端的授权事实写在 aircli-notes/research-frontend-permissions.md，界面表现见 access-ui.md，决定见 decisions.md 第 19 条。要点：

- 后端给事实、前端不求值：账号级事实一次取全集（`access.capabilities`），资源级事实按需取（`access.check`，同一轮渲染里要的合成一次，每次至多 200 条），说明用 `access.explain`；每份事实带 `authz_revision`，拒绝带固定原因码。
- 功能模块只声明 op（可带资源名）：模块清单的 `requires`、`ActionButton`、`AccessFieldset`；只有 `src/access/` 接触权限事实，来源只经 `FactSource`，所有请求只经 `src/control/` 传输层。
- 导航、命令面板、按钮、表单组、通知入口一律“禁用并给原因”，不隐藏；直达无权页面显示无权页。适用性与业务状态不属于权限模块，由业务模块自己表达（research 第 4.7 节，决定 27）。
- 依赖的后端接口作为独立后端批次（research 第 9 节），前端不改后端，也没有任何运行时假实现。
