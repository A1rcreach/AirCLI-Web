# 应用外壳与导航布局规范

实现位置：`src/layout/`（`AppShell`、`Sidebar`、`Topbar`、`NodeSwitcher`、`ScrollRegion`、`Panel`、`StatusBar`、`Inspector`、`InspectorContent`、`PageScaffold`、`SplitView`、`viewport.ts`）。

## 1. 视口级网格外壳

控制台采用撑满浏览器视口的固定外框（`height: 100dvh; overflow: hidden`），根文档（`html`、`body`、`#root`）禁止整页滚动，所有滚动严格限制在各自内容区域的 `ScrollRegion` 容器内：

```text
┌──────────┬───────────────────────────────────────────┐
│          │ 顶栏 Topbar（48px）                         │
│ 侧栏     ├──────────────────────────────┬────────────┤
│ Sidebar  │ 主区 Main Stage（独立滚动）    │ 详情面板     │
│ 240px    │                              │ Inspector  │
│ / 56px   │                              │ 360px 可选  │
├──────────┴──────────────────────────────┴────────────┤
│ 状态栏 StatusBar（28px）                               │
└──────────────────────────────────────────────────────┘
```

| 区域 | 尺寸与位置 | 核心职责与构成 | 滚动行为 |
| :--- | :--- | :--- | :--- |
| **侧栏 (`Sidebar`)** | 展开 `240px`；折叠 `56px` | 品牌标识、`NAV_GROUPS` 五大业务分组导航（无权模块呈 `aria-disabled` 非链接态）、侧栏折叠开关 | 导航区独立滚动，品牌头与底部操作固定 |
| **顶栏 (`Topbar`)** | 高度 `48px` | 窄屏菜单按钮、当前路由面包屑、目标节点切换器（`NodeSwitcher`）、命令面板触发器、语言/主题切换、检查器开关、通知入口、账号菜单 | 固定不滚动；窄屏将语言、主题与检查器收敛至「更多」菜单 |
| **主区 (`Main`)** | 占据中心弹性轨道 `minmax(0, 1fr)` | 承载路由页面与 `PageScaffold`（统一页眉、限制最大内容宽 `--layout-content-max-width: 1200px`） | 主内容区独立滚动并参与路由滚动恢复 |
| **详情面板 (`Inspector`)** | 宽屏停靠宽 `360px` | 通过 `<InspectorContent title onClose>` Portal 注入上下文辅助详情与快捷说明；无挂载内容时展示占位说明 | 头部标题与关闭按钮固定，内部独立滚动 |
| **状态栏 (`StatusBar`)** | 高度 `28px` | 控制服务连接指示、SSE 实时事件流状态（`live` / `connecting` / `reconnecting`）、当前作用节点（`local` 或远端节点标签）、只读模式徽标、当前账号与角色列表、8 位契约短指纹（`wide:` 断点显示） | 固定不滚动，等宽微字排版 |

## 2. 独立滚动与复用布局组件

- **`ScrollRegion`**：通过 `min-height: 0; overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable` 防止内容撑破外框并消除滚动条显隐造成的抖动；支持传入 `restorationId` 对接路由层缓存滚动位置。
- **`SplitView`**：提供主从两栏并排浏览、中间 `1px` 可拖拽或键盘方向键调整宽度的通用分栏容器（如面板测试与需双栏对比的视图）；业务列表页面默认采用全宽表/列表与详情子路由切换或 `Inspector` 配合呈现，以保障日志、终端与图表展示宽度。

## 3. 响应式断点行为

断点常量定义于 `src/styles/tokens.css` 并与 `src/layout/viewport.ts` 通过单元测试保持严格同步：

| 视口宽度 | 侧栏形态 | 检查器 (`Inspector`) 形态 | 主区与顶栏调整 |
| :--- | :--- | :--- | :--- |
| `>= 1280px` | `240px` 展开（可手动收起至 `56px`） | 停靠于主区右侧网格列中 | 全功能展示；`>= 1600px`（`wide`）额外显示状态栏短指纹 |
| `960px – 1279px` | `240px`（可手动收起） | 改为右侧浮动抽屉覆层，不挤压主区 | 主区保持完整可用宽度 |
| `640px – 959px`（`compact`） | 自动折叠为 `56px` 图标导航栏（名称进入提示） | 右侧浮动抽屉覆层 | 主区正常渲染，状态栏精简次要信息 |
| `< 640px`（`narrow`） | 隐藏侧栏，由顶栏左上角菜单键呼出左侧抽屉 | 底部弹出式交互面板（Bottom Sheet） | 顶栏次要控件收纳至「更多」菜单，按钮触控尺寸放大 |

## 4. 全局快捷键与命令面板

全站唯一键盘事件分发器位于 `src/primitive/keyboard/ShortcutProvider.tsx`：

- `Ctrl / Cmd + K`：打开或关闭命令面板（`CommandPalette`），支持页面跳转、全局主题/语言切换与面板开关。匹配按前缀、子串、子序列优先级排序（`command-filter.ts`）。
- `Ctrl / Cmd + \`：折叠或展开侧栏。
- `Ctrl / Cmd + .`：展开或收起右侧详情面板。
- `Esc`：逐层关闭当前最顶层浮层或命令面板（全屏终端模式下 `Esc` 优先透传给远端交互程序）。
- 自定义两键跳转快捷键可在设置项 `ui.shortcuts_go_to` 中配置（内置冲突校验）。

外框及导航组件仅通过 `src/routing` 暴露的 `AppLink`、`useCurrentRoute`、`useIsActive` 与 `useNavigation` 与路由层交互，确保页面切换时应用外壳保持挂载不闪烁。
