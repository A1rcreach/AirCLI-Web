# 可访问性、国际化与插件边界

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
- 服务端错误信息：CTL 服务返回 `AIR-*` 错误码、详情和请求 ID，前端按码翻译标题、原样显示详情并附请求 ID（与 CLI 的“本地化标题（码）：详情”同一口径）。

## 3. 插件 iframe 边界

- 插件页面在主区内的 `<iframe sandbox="allow-scripts">` 中运行：**不给** allow-same-origin、allow-top-navigation、allow-popups、allow-forms（需要时逐项申请）。插件拿不到主应用的 Cookie、存储和 DOM。
- 通信只走 `postMessage`，宿主校验 `event.source` 与消息结构；消息协议不带版本号，兼容性只看接口指纹（下一条）。
- 接口契约用指纹校验：插件清单声明它依赖的宿主接口指纹（接口定义的哈希），宿主启动插件前比对，不一致拒绝加载并在“系统设置 / 插件”显示原因。
- 插件发起的任何写操作都经宿主代理到 CTL 服务，用当前账号的权限判定、走同样的两档确认、进同样的审计，审计里标注来源插件。
- 主题与语言：宿主把当前 token 值（解析后的 CSS 变量）与 locale 通过 postMessage 推给插件，插件可以选择使用；宿主的 CSS 不注入 iframe。
- 外框不变：插件只占主区（以及可选的详情面板），不能改侧栏、顶栏、状态栏。
- CSP：插件资源同源由 CTL 服务提供，`frame-src 'self'`，插件内不允许加载外部来源（待确认是否放开）。

## 4. 构建与嵌入

- `vite build` 输出 `dist/`，`base: "./"` + hash 路由，Go 侧 `embed` 后静态托管即可，无需回退规则。
- 字体、图标、样式全部打包，无外部请求；拉丁字体子集约 270 KB，中文用系统字体。
- 主包约 485 KB（gzip 约 156 KB），设计样张按需加载；业务模块实现时按路由拆包。
