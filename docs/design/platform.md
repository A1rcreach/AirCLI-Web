# 可访问性、国际化、插件边界、构建、路由层与配置注册表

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

后端插件模块还不存在，本节是插件模块实现时的设计。插件能力采用开发者声明、安装者逐项批准的权限清单模型：是否接受风险由用户决定，不做一刀切的封禁；但没声明、没批准的能力一律没有。

- 基线（任何插件都一样）：插件页面在主区内的 `<iframe sandbox="allow-scripts">` 中运行，永远不给 allow-same-origin 和 allow-top-navigation；插件拿不到主应用的 Cookie、存储和 DOM，也不能改顶层地址。插件资源由 CTL 服务同源提供（`/plugin-assets/<id>/`）。
- 可声明的权限（写在插件清单文件里）：

| 权限 | 批准后得到什么 | 安装时显示的风险说明 |
| --- | --- | --- |
| `sandbox.forms` | iframe 加上 allow-forms | 插件可以提交表单，可能把你填写的内容发往插件指定的地址 |
| `sandbox.popups` | iframe 加上 allow-popups | 插件可以打开新窗口或标签页，可能用于钓鱼页面 |
| `origins`：具体 origin 列表 | 这些 origin 进入该插件的 CSP（frame-src、connect-src） | 插件可以从这些外部地址加载内容、向它们发送数据；逐个 origin 列出 |
| `inspector` | 插件可以在详情面板挂载一个视图 | 插件可以在详情面板显示内容，和主区同时可见 |

- 外部来源必须写具体 origin（协议 + 主机 + 可选端口，例如 `https://status.example.com`），不允许通配符；清单里出现通配符或格式不合法的 origin，安装直接失败并显示原因。
- 安装：系统列出权限清单和每项的风险说明，由安装者（需要插件安装权限的账号）逐项明确批准或拒绝，没有“全部批准”的默认勾选。安装本身按高危写操作处理（按住确认）。
- 生效：宿主只按已批准的项生成该插件的 sandbox 属性和 CSP。`frame-src`、`connect-src` 只放已批准的 origin（没有批准任何 origin 时为 `'self'` / `'none'`）；`inspector` 没批准，详情面板就不挂载插件视图。被拒绝的权限对应的能力，插件就用不了。
- 未声明的权限一律没有。插件新版本如果新增权限，升级时必须重新批准新增的项，未批准前新版本不启用（继续运行旧版本或停用，由安装者选择）。已批准的权限可以随时撤销，撤销后立即按新的批准结果重新生成 sandbox 和 CSP 并重载插件。
- 批准、拒绝、撤销都记入审计：谁、哪个插件、哪个版本、哪项权限（含具体 origin）、结果。
- 插件详情页（系统设置下的插件清单）列出每项权限的状态：已批准 / 已拒绝 / 未声明，以及批准人和时间。
- 通信只走 `postMessage`，宿主校验 `event.source` 与消息结构；消息协议不带版本号，兼容性只看接口指纹（下一条）。插件内部导航只经 postMessage 通知宿主（宿主校验是相对路径），由宿主更新地址，浏览器前进后退由宿主历史统一管理。
- 接口契约用指纹校验：插件清单声明它依赖的宿主接口指纹（接口定义的哈希），宿主启动插件前比对，不一致拒绝加载并显示原因。
- 插件发起的任何写操作都经宿主代理到 CTL 服务，用当前账号的权限判定、走同样的两档确认、进同样的审计，审计里标注来源插件。
- 主题与语言：宿主把当前 token 值（解析后的 CSS 变量）与 locale 通过 postMessage 推给插件，插件可以选择使用；宿主的 CSS 不注入 iframe。
- 外框不变：插件不能改侧栏、顶栏、状态栏。

## 4. 构建与嵌入

- `vite build` 输出 `dist/`，`base: "/"`；Go 侧 `embed` 后由 CTL 服务静态托管。
- 路由用浏览器 history（不用 hash）。CTL 网页只挂在站点根路径（网关站点路由 `/=console`），不存在任意前缀；URL 干净，深链可以直接写进 CLI 输出、通知正文和审计详情；`#` 留给页面内锚点；OIDC 登录回跳用普通路径。
- CTL 的回退规则：GET / HEAD、路径不在 `/api/`、`/assets/`、`/plugin-assets/` 之下、且 Accept 含 `text/html` 时，返回嵌入的 index.html（`Cache-Control: no-store`）；`/assets/*` 文件名带内容哈希，`Cache-Control: public, max-age=31536000, immutable`；其余未知路径一律 404。
- 字体、图标、样式全部打包，没有任何外部请求，也不依赖系统字体。字体在二进制里合计约 10.5 MB，浏览器按 unicode-range 只下载用到的分片（见 brand.md 第 5 节）。
- 拆包：路由插件的 autoCodeSplitting 打开，每个模块一个块，设计样张单独一块；主包体积由构建检查把关（现在约 485 KB，gzip 约 156 KB）。

## 5. 路由层

路由库是 TanStack Router（`@tanstack/react-router`，文件式路由，由 `@tanstack/router-plugin` 的 Vite 插件生成类型安全的路由树）。路由层是一个独立模块 `src/routing/`，对应用其他部分只暴露自己的接口；app-shell、组件和功能模块只依赖这套接口，以后换成 React Router 只改 `src/routing/`。

```
src/routing/
  index.ts             唯一出口：下面这些类型、Hook 和组件，不再导出别的
  paths.ts             RoutePath：生成路由树里所有路径的联合类型；RouteParams<P>、RouteSearch<P>
  RouterHost.tsx       创建路由器（浏览器 history）并挂载；只在 main.tsx 用
  AppLink.tsx          <AppLink to params search>：受类型检查的链接，带当前项状态（aria-current）
  navigation.ts        useNavigation()：navigate({ to, params, search, replace })、back()
  current-route.ts     useCurrentRoute()：当前路径、参数、匹配链；useIsActive(path, { exact })
  search.ts            useSearchState(path)：读当前路由的搜索参数，set / patch / reset 写回 URL
  deep-link.ts         buildHref({ to, params, search })：纯函数，生成深链（CLI、通知、审计详情用同一个格式）
  guards.ts            模块读权限 → 路由守卫：无权时不跳转，渲染该模块的原因说明页
  routes/              文件式路由（TanStack 约定；$ 为参数，_ 前缀为无路径布局），routeTree.gen.ts 由插件生成
```

- 定义路由：路由结构的唯一来源是 `src/routing/routes/`。路由文件只做装配：从功能模块引入页面组件和搜索参数解析函数，接上 TanStack 的 `createFileRoute`。
- 搜索参数：每个功能模块在自己目录里写纯函数 `parseXxxSearch(raw: Record<string, unknown>): XxxSearch`（手写校验，不引入 zod；非法值按默认值处理，不报错），路由文件把它交给 `validateSearch`。模块代码里没有任何路由库的类型。
- 导航与匹配：侧栏、面包屑、命令面板、列表行都只用 `AppLink`、`useNavigation`、`useCurrentRoute`、`useIsActive`。
- 模块清单（manifest）不再定义路由，只引用 `RoutePath` 里的路径，继续作为导航、命令面板、面包屑的元数据来源。
- 滚动恢复：路由器打开 scrollRestoration，按滚动区缓存位置；`ScrollRegion` 的 `restorationId` 属性由 `src/routing` 转成 TanStack 需要的属性，组件本身不知道路由库。
- 强制：ESLint `no-restricted-imports` 在 `src/routing/**` 以外禁止 `@tanstack/react-router`、`@tanstack/router-*`，全仓禁止 `react-router`。另有一个测试扫描 `src/`，发现 `src/routing/` 以外引用了路由库就失败；还检查每个模块清单的路径都在生成的路由树里。
- 测试：组件测试用 `src/testing/` 里的 `renderWithRouter`，它内部用 `createMemoryHistory`，测试代码同样不直接引用路由库。
- 换库的代价：要重写 `src/routing/` 的实现和 `routes/` 下的装配文件；接口、功能模块、app-shell 和组件不动。

## 6. 配置注册表与设置面板

采用“注册加聚合”：每个模块导出声明式的配置描述（纯数据），启动时登记到中央配置注册表；配置面板只读注册表，按类别聚合渲染，不认识具体模块。增删模块不改面板。

```
src/settings/
  descriptor.ts        SettingHint：key（必须是后端目录里的键）、category、标题与说明的文案键、控件提示（开关 / 选择 / 时长 / 数字）、单位、排序
  registry.ts          启动时收集各模块的 SettingHint；与后端目录比对
  resolve.ts           纯函数：resolve(policy, user, default) → { value, source, lock }
  settings-store.ts    读写用户值：本地缓存 + 服务端校对
  SettingsPanel.tsx    读注册表，按类别分组渲染；不引用任何具体模块
src/modules/<模块>/settings.ts   该模块的 SettingHint 列表（纯数据，没有逻辑）
```

- 目录和 schema 归后端：配置项有哪些、类型、取值范围、默认值都由 CTL 服务的配置目录下发。前端模块只能为目录里已有的键登记展示提示，不能私自新增配置项。登记了目录里没有的键：开发构建报错，正式构建忽略并记一条控制台警告。目录里有、但没有任何模块登记提示的键，按 schema 用通用控件显示，放进“其他”类别，不会丢。
- 同步与缓存：用户值存在服务端，跨设备同步。启动时先用本地缓存（按账号分开存）渲染，再向服务端校对；不一致时以服务端为准，直接替换，不弹提示。写操作必须经服务端成功才算数，离线时设置项不可改（显示 CTL 未连接的原因）。
- 解析顺序：管理员策略 > 用户值 > 默认值。`resolve` 返回值和来源；被策略锁定的项显示锁形图标，悬停或聚焦显示原因（读屏通过 `aria-description` 读出），控件不可改。
- 安全相关项（如按住确认时长）有管理员下限：控件的可选范围从下限开始，服务端同样校验；这类改动记审计。主题、密度、字体等界面偏好也存服务端，不只放浏览器本地。
- 权限：读写设置都走 CTL 的 op，按账号授权；系统级设置（CTL、守护进程）和个人偏好在同一个面板里，按类别分开，可写性各自由授权结论决定，不可写的项照常显示原因。
- 不进配置的：不可读模块的显示方式（固定设计，decisions.md 第 9 条）。
- 键名清单和 op 名：以 `/workspace/programs/aircli-notes/research-frontend-settings.md` 和服务抽象计划里“前端配置注册表与用户设置”一节为准，两份写好后同步进本节和 pages.md 的“设置”一节。
