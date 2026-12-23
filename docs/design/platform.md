# 平台机制：无障碍、国际化、路由与配置体系

## 1. 无障碍规范（WCAG 2.2 AA）

- **对比度与双重表达**：正文对比度 ≥ 4.5:1，焦点环与非文字控件边界 ≥ 3:1（详表见 [dark-theme.md](./dark-theme.md)）。所有状态指示同时包含色彩与明确文案，不单纯依赖颜色区分语义。
- **焦点管理**：全局 `:focus-visible` 采用双环样式；交互菜单、下拉框与对话框由 Radix UI 托管焦点陷阱与 `Esc` 关闭；命令面板使用 `combobox` + `listbox` 语义。
- **语义地标与键盘**：提供 `nav`（侧栏）、`header`（顶栏）、`main`（主区，含首按 Tab 显现的“跳到主内容”链接）、带 `aria-label` 的 `region`（`ScrollRegion`）与 `footer`（状态栏）。所有操作及长按确认均支持完整键盘操作。
- **不可用语义与动效降级**：权限/离线/只读受限元素使用 `aria-disabled="true"` + `aria-describedby` 说明原因；尊重系统与账户级减少动效设置（长按确认的功能防误触计时除外）；`<html lang>` 随界面语言动态同步。

## 2. 国际化规范（简体中文 / 英文）

- **强类型词条契约**：界面词条按键的第一段分册，放在 [`src/i18n/messages/zh-CN/`](../../src/i18n/messages/zh-CN/) 与 [`src/i18n/messages/en/`](../../src/i18n/messages/en/)。[`src/i18n/messages/zh-CN.ts`](../../src/i18n/messages/zh-CN.ts) 合并中文分册，仍是全量翻译键的唯一基准源；`en.ts` 合并英文分册，并通过类型约束强制保持键集合一致。单元测试校验双语键对齐与非空值。
- **零外部依赖插值**：通过 `useI18n()` 提供 `t(key, vars)` 轻量插值及统一格式化器 `format`（`src/i18n/format.ts`）；唯一时长格式化函数 `formatDuration` 取最大两个非零单位展示。
- **错误与后端消息**：服务端 `AIR-*` 错误信封是 `{code, text, request_id}`。`ControlError` 保存错误码、`text`（具体的 `err.detail.*` 键与参数）和请求 ID。界面按错误码显示本地标题，详情经契约 `messages` 按当前 `ui.locale` 渲染。成功回执、采纳说明、候选 `summary` / `blocked` / `observed` 同样是 `{key, args}`，键为 `result.*`，经契约 `messages` 按 `ui.locale` 渲染。能力拒绝、服务阶段原因、运行时未就绪原因、候选列举失败同样是 `{key, args}`，界面用同一套渲染。通知正文、审计原因与权限说明同样依据契约 `messages` 渲染（支持 `time` / `duration` / `text` 类型参数）。授权解释页按 `reason_code` 渲染目录句。设置项标题与说明来自 `setting.catalog`；设置保存失败的详情跟随当前界面语言。
- **语言持久化**：界面语言状态交由设置系统（`ui.locale`，默认 `auto` 按浏览器偏好匹配）并缓存于设置存储中。

## 3. 路由封装与数据通信

### 3.1 路由边界（`src/routing/`）

控制台采用 TanStack Router 文件式路由与浏览器 History 模式（控制服务 HTTP 入口为非 `/api/`、`/assets/`、`text/html` 请求回退 `index.html`）。全部路由器 API 严格封装在 `src/routing/` 内，由 ESLint `no-restricted-imports` 与架构测试（`src/routing/boundary.test.ts`）强制禁止其他目录直接导入 `@tanstack/react-router`：

- 业务模块通过 `<AppLink>`、`useNavigation()`、`useCurrentRoute()`、`useIsActive()` 与纯函数 `buildHref()` 进行导航与深链构造。
- `parseAppScope(pathname)` 从路径派生三态作用域：`global`、`host`、`governance`。单机路径为 `/hosts/$hostId/...`，本机主机 ID 为 `local`；治理路径以 `/governance` 为前缀。
- 每个功能模块在同目录导出纯函数 `parse*Search()` 解析并校验 URL 搜索参数（异常值静默回退至默认值），不引入额外 schema 库。

### 3.2 传输层、契约门与实时通道（`src/control/` & `src/events/`）

- **契约同步**：`npm run contract:sync` 从控制端仓库读取已校验 SHA-256 指纹的契约并生成 `src/contract/contract.ts` 与 `src/contract/cli.ts`。所有出现于界面文案或源代码中的 `airctl ...` 命令提示均受 `src/contract/cli.test.ts` 校验，确保均为真实存在的命令前缀。
- **契约门（`ContractGate`）**：应用挂载外层通过 `GET /api/contract`（依赖浏览器标准 ETag / 304 校验，不另设前端缓存）核对前后端指纹一致；若启动时不一致或运行期间收到 `409 AIR-CONTRACT`，立即阻断操作并引导刷新页面。所有控制面请求自动附带 `X-AirCreach-Contract` 头。
- **SSE 实时事件流（`src/events/`）**：应用全局共享一条 `GET /api/events` 连接（按契约指纹与 `Last-Event-ID` / `?since=` 断线续传），遇拒绝时先探测 `identity.whoami` 以触发正常的会话失效或契约不一致流程，正常重连采用 1–30 秒指数退避；服务列表与详情在收到事件时合批触发后台重读。
- **终端会话通道（`src/control/session.ts`）**：基于同源 WebSocket 承载容器交互式终端流，首帧携带确认令牌与契约指纹，后续传递 Base64 字节流与窗口行列调整事件；连接断开即结束会话，重连视为新会话。

## 4. 设置注册表与聚合面板（`src/settings/`）

设置系统采用**“后端声明目录 + 前端聚合展示提示”**机制：

- **单一 Schema 源**：配置项定义、作用范围（`account` / `system`）、类型约束、默认值与中英文案均由控制服务 `setting.catalog` 下发。
- **前端生效键清单**：`src/settings/catalog.ts` 当前注册 **46 个前端生效配置项**（`account` 级 27 项、`system` 级 19 项）；各模块仅在 `settings.ts` 登记纯数据形式（无文案、无组件）的 `SettingHint { key, control?, format? }`。
- **目录与展现差异说明**：后端目录中包含的 3 项预设键（`notify.toast_min_severity`、`notify.desktop`、`service.columns`）与 2 项界面相关预留插件显示键（对应独立插件视图尚未启用前仅作目录配置保留）遵循既有契约规则；前端未启用的键不纳入 `SETTING_KEYS`，避免展示无效控件。
- **缓存与乐观同步**：`localStorage["aircli.settings.cache"]` 仅用于消除首屏主题、语言、字号（`ui.font_scale`）与表格密度（`data-density="compact"`）闪烁及支持离线只读回显；启动后并行拉取 `setting.catalog` 与 `setting.show` 并以服务端为最终权威。修改 `account` 项走 `self_service` 效果立即保存并在失败时自动回滚；修改 `system` 项或策略锁定/下限则走管理员 `critical` 确认流程。

## 5. 构建输出与分发校验

- `vite build` 开启路由按需自动拆包，并通过 `vite.config.ts` 将第三方依赖稳定划分为 `vendor-react`、`vendor-router`、`vendor-query`、`vendor-motion`、`vendor-charts`、`vendor-radix`、`vendor-icons` 与 `vendor` 块。
- 构建插件 `src/control/vite.ts` 自动向产物根目录写入 `contract-fingerprint.txt`。
- `node scripts/check-dist.mjs` 负责检验构建产物中绝不包含开发环境专属的 `showcase` 样张路由，且 `dist/contract-fingerprint.txt` 与当前 `src/contract/contract.ts` 指纹严格一致。

## 6. 扩展边界预留说明（插件机制）

当前控制台专注于原生服务、多节点、网关站点、证书、身份与 SSO/JIT 治理，未启用第三方前端插件管理页面与沙箱挂载视图；设置系统中与插件全局策略相关的 `plugin.*` 项及审计记录中的 `web:plugin:<id>` 入口标识仍遵循控制端契约正常解析与展示。未来如需引入扩展界面视图，须沿用「`<iframe sandbox="allow-scripts">` 无同源权限 + 严格 CSP 白名单 + 安装者逐项显式授权 + 签名哈希校验」隔离模型。
