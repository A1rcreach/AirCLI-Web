# 平台机制：无障碍、国际化、路由与配置体系

> 契约同步、SSE 三态实时协议与终端通道详述见 [`../engineering/contract-and-realtime.md`](../engineering/contract-and-realtime.md)；构建拆包与校验流水线详述见 [`../engineering/development-and-build.md`](../engineering/development-and-build.md)。

## 1. 无障碍规范（WCAG 2.2 AA）

- **对比度与双重表达**：正文对比度 ≥ 4.5:1，焦点环与非文字控件边界 ≥ 3:1（详表见 [dark-theme.md](./dark-theme.md)）。所有状态指示同时包含色彩与明确文案，不单纯依赖颜色区分语义。
- **焦点管理**：全局 `:focus-visible` 采用双环样式；交互菜单、下拉框与对话框由 Radix UI 托管焦点陷阱与 `Esc` 关闭；命令面板使用 `combobox` + `listbox` 语义。
- **语义地标与键盘**：提供 `nav`（侧栏）、`header`（顶栏）、`main`（主区，含首按 Tab 显现的“跳到主内容”链接）、带 `aria-label` 的 `region`（`ScrollRegion`）与 `footer`（`StatusBar`）。所有操作及长按确认均支持完整键盘操作。
- **不可用语义与动效降级**：权限/离线/只读受限元素使用 `aria-disabled="true"` + `aria-describedby` 说明原因；尊重系统与账户级减少动效设置（长按确认的功能防误触计时除外）；`<html lang>` 随界面语言动态同步。

## 2. 国际化规范（简体中文 / 英文）

- **强类型词条契约**：界面词条按键的第一段分册，放在 [`src/i18n/messages/zh-CN/`](../../src/i18n/messages/zh-CN/) 与 [`src/i18n/messages/en/`](../../src/i18n/messages/en/)。[`src/i18n/messages/zh-CN.ts`](../../src/i18n/messages/zh-CN.ts) 合并中文分册，是全量翻译键的唯一基准源；`en.ts` 合并英文分册，并通过类型约束强制保持键集合一致。单元测试校验双语键对齐与非空值。
- **零外部依赖插值**：通过 `useI18n()` 提供 `t(key, vars)` 轻量插值及统一格式化器 `format`（`src/i18n/format.ts`）；唯一时长格式化函数 `formatDuration` 取最大两个非零单位展示。
- **错误与后端消息**：服务端 `AIR-*` 错误信封是 `{code, text, request_id}`。`ControlError` 保存错误码、`text`（具体的 `err.detail.*` 键与参数）和请求 ID。界面按错误码显示本地标题，详情经契约 `messages` 按当前 `ui.locale` 渲染。成功回执、采纳说明、候选 `summary` / `blocked` / `observed`、能力拒绝、服务阶段原因、运行时未就绪原因、通知正文、审计原因与权限说明同样经契约 `messages` 渲染。授权解释页按 `reason_code` 渲染目录句。设置项标题与说明来自 `setting.catalog`。
- **语言持久化**：界面语言状态交由设置系统（`ui.locale`，默认 `auto` 按浏览器偏好匹配）并经 `src/primitive/storage/` 缓存。

## 3. 路由封装与数据通信

### 3.1 路由边界（`src/routing/`）

控制台采用 TanStack Router 文件式路由与浏览器 History 模式（`base: "/"`，控制服务 HTTP 入口为非 `/api/`、`/assets/` 的 `text/html` 请求回退 `index.html`）。全部路由器 API 严格封装在 `src/routing/` 内，由 ESLint `no-restricted-imports` 与边界测试（`src/routing/boundary.test.ts`）强制禁止其他目录直接导入 `@tanstack/react-router`：

- 业务模块通过 `<AppLink>`、`useNavigation()`、`useCurrentRoute()`、`useIsActive()` 与纯函数 `buildHref()` 进行导航与深链构造。
- `parseAppScope(pathname)` 从路径派生四态作用域：`global`、`host`、`governance`、`account`。单机路径为 `/hosts/$hostId/...`（本机主机 ID 为 `local`）；治理路径以 `/governance` 为前缀；个人域以 `/account` 为前缀。
- 每个功能模块在同目录导出纯函数 `parse*Search()` 解析并校验 URL 搜索参数（异常值静默回退至默认值），不引入额外 schema 库。

### 3.2 传输层、契约门与实时通道（`src/control/` & `src/events/`）

- **契约同步与门禁**：`npm run contract:sync` 单向生成 `src/contract/contract.ts` 与 `src/contract/cli.ts`；启动与运行期由 `ContractGate`（`GET /api/contract` + `X-AirCreach-Contract` + `409 AIR-CONTRACT`）保障一致性。
- **SSE 三态实时协议**：全局事件流（`GET /api/events`）与单机 Sentinel 遥测流共用 `src/control/sse.ts` 的三态帧（`data` / `done` / `error`）与 5 状态机（`connecting` / `live` / `reconnecting` / `done` / `error`），按永久/瞬态错误分级重连并在 `StatusBar` 与 `EventStatusHint` 穷尽映射。
- **终端会话通道**：`src/control/session.ts` 经同源 WebSocket 承载交互式终端流。

完整协议、错误码集合与探活防重入机制见 [`../engineering/contract-and-realtime.md`](../engineering/contract-and-realtime.md)。

## 4. 设置注册表与聚合面板（`src/settings/`）

设置系统采用**“后端声明目录 + 前端聚合展示提示”**机制：

- **单一 Schema 源**：配置项定义、作用范围（`account` / `system`）、类型约束、默认值与中英文案均由控制服务 `setting.catalog` 下发。
- **前端生效键清单**：`src/settings/catalog.ts` 当前注册 **46 个前端生效配置项**；各模块仅在 `settings.ts` 登记纯数据形式（无文案、无组件）的 `SettingHint { key, control?, format? }`。
- **目录与展现差异说明**：后端目录中包含但前端未启用的预留键不纳入 `SETTING_KEYS`，避免在设置面板展示无效控件。
- **缓存与乐观同步**：本机缓存统一经 `src/primitive/storage/`（键名前缀 `aircli.`）管理，仅用于消除首屏主题、语言、字号（`ui.font_scale`）与表格密度（`data-density="compact"`）闪烁及支持离线只读回显；启动后并行拉取 `setting.catalog` 与 `setting.show` 并以服务端为最终权威。修改 `account` 项走 `self_service` 立即保存并在失败时自动回滚；修改 `system` 项或策略锁定/下限走管理员 `critical` 确认流程。

## 5. 构建输出与分发校验

- `vite build` 开启路由按需自动拆包，并划分 12 组稳定 `vendor-*` 块；`src/control/vite.ts` 自动写出 `dist/contract-fingerprint.txt`。
- `scripts/check-dist.mjs` 已并入 `npm run check` 与 `npm run build`，强制校验生产产物零 `showcase` 残留且契约指纹一致。

详细拆包清单与校验流水线见 [`../engineering/development-and-build.md`](../engineering/development-and-build.md) 与 [`../engineering/testing-and-quality.md`](../engineering/testing-and-quality.md)。

## 6. 扩展边界预留说明（插件机制）

当前控制台专注于原生服务、多节点、网关站点、证书、身份与 SSO/JIT 治理，未启用第三方前端插件管理页面与沙箱挂载视图；设置系统中与插件全局策略相关的 `plugin.*` 项及审计记录中的 `web:plugin:<id>` 入口标识仍遵循控制端契约正常解析与展示。未来如需引入扩展界面视图，须沿用「`<iframe sandbox="allow-scripts">` 无同源权限 + 严格 CSP 白名单 + 安装者逐项显式授权 + 签名哈希校验」隔离模型。
