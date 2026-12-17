# 组件划分与目录结构

## 1. 三层

| 层 | 目录 | 定义 | 依赖规则 |
| --- | --- | --- | --- |
| 基础组件 | `src/components/base/` | 与业务无关的单一控件；只读 token；可在任何产品里复用 | 只依赖 Radix、token、i18n（用于“取消 / 确认”等通用文案） |
| 复合组件 | `src/components/composite/` | 多个基础组件组合出的交互模式，知道“权限”“命令”这类平台概念，但不知道具体业务 | 依赖基础组件、`access/`、`i18n/` |
| 业务组件 | `src/modules/<模块>/` | 某个后端模块专属的视图（服务表、站点表单、角色差异预览…） | 依赖前两层；模块之间不互相引用 |

布局容器在 `src/layout/`，单独一层：只有外框和页面骨架，不含业务。

### 第一阶段已实现

- 基础：Button、HoldToConfirmButton（按住确认）、ConfirmButton（点击 + 确认气泡）、TextField、Select、Switch、Card（含 Header / Body / Footer）、Badge、Tooltip、Dialog、Toast（Provider + useToast）、Skeleton、Kbd；内部件 FieldFrame（字段外框）、field-control（aria 关联与控件外框样式）、button-styles（按钮变体）。
- 复合：ActionButton（业务状态原因 `blocked` → 权限判定 → 不可用原因 → 确认档位）、CommandPalette + command-filter、SearchInput（工具条搜索框，无可见标签）、Sparkline（迷你趋势线，纯 SVG，缺口用 null）。
- 布局：AppShell、Sidebar、Topbar、ScrollRegion、Panel、StatusBar、Inspector、PageScaffold、SplitView（列表 + 详情两栏，separator 可拖动、方向键调宽，窄屏只显示一栏）、viewport（断点）。
- 模块骨架：10 个业务模块的 manifest + PlannedPage 占位；showcase（设计样张）。

### 业务阶段计划的复合组件

DataTable（虚拟滚动、列配置、sticky 表头）、DiffView（配置 / 权限差异）、PermissionMatrix、AuditTrail、EmptyState（航迹母题）、TrailLoader（航迹描线加载）、CodeBlock / LogView（等宽、独立滚动）、FormSection、SegmentedControl、DropdownMenu、Tabs。

## 2. 目录结构

```
src/
  main.tsx                 入口：字体、样式、Provider、RouterHost
  app/                     应用装配：AppProviders、AppFrame（外框 + 命令）、fonts、NotFoundPage
  routing/                 路由层：唯一可以引用路由库的目录；对外只有 index.ts 的接口；routes/ 是文件式路由（platform.md 第 5 节）
  settings/                配置注册表、解析、本地缓存与服务端校对、SettingsPanel（platform.md 第 6 节）
  styles/                  tokens.css、theme.css、base.css、materials.css、app.css
  theme/                   主题状态（data-theme、存储）
  i18n/                    文案表（messages/zh-CN.ts 为键的来源，en.ts 类型强制对齐）、Provider、translate
  access/                  权限事实消费：FactSource、权限仓库与 hooks、页面门禁、无权页、说明卡、表单组（access-ui.md）
  control/                控制服务传输层：网页调用后端的唯一通道（信封、修订号、确认头、契约头）、契约守卫、写指纹文件的构建插件
  contract/                后端 tools/apigen 生成的 contract.ts（npm run contract:sync 从后端提交复制，不手改）
  layout/                  外框与页面骨架
  components/
    base/                  基础组件（每个组件一个文件，测试同目录）
    composite/             复合组件
  modules/
    module-manifest.ts     模块清单类型
    registry.ts            注册表
    PlannedPage.tsx        业务页占位
    <模块>/manifest.ts     每个后端模块一个目录（overview、services、runtimes、sites、certificates、identity、audit、notifications、monitoring、settings、showcase）；可选 settings.ts（配置展示提示，纯数据）、search.ts（搜索参数解析，纯函数）
  testing/                 测试 setup 与 renderWithProviders
  assets/brand/            标志、字标
```

## 3. 编码约束

- **按语义命名，不建杂物目录**：common、utils、helpers、misc、shared 被 ESLint（no-restricted-imports）和测试同时禁止；一个辅助函数属于谁就放在谁旁边（例如 `field-control.ts` 属于表单字段）。
- **组件内聚、单一职责**：一个文件一个组件（加它的私有小部件）；Context 与 Hook 放在 `*-context.ts`，Provider 放在 `*Provider.tsx`，满足 React 热更新边界。
- **样式只用 token**：组件里不写色值（测试扫描 components 与 layout 目录，出现 `#xxx` 或 `rgb(数字` 即失败）；Tailwind 默认调色板已清空。
- **路由库只在 `src/routing/` 里引用**：其他目录引用 `@tanstack/react-router`、`@tanstack/router-*` 或 `react-router` 会被 ESLint 和测试同时拦下。
- **不可读模块的导航项是固定设计**：Sidebar 和 CommandPalette 对不可读模块渲染 `aria-disabled` 的非链接元素，原因写进 `aria-description`，悬停或聚焦时显示，不用锁形图标。
- **不可用 ≠ 禁用**：权限或模式导致的不可用用 `unavailableReason`（aria-disabled + 原因），只有表单本身状态才用 `disabled`。
- **TypeScript 严格模式**：strict、noUncheckedIndexedAccess、noImplicitOverride、verbatimModuleSyntax。
- **测试**：Vitest + Testing Library，按用户可感知的行为写（角色、名称、描述），不测实现细节。

## 4. 表面层次、动效与渐进式披露

- **四层表面**：画布（`--color-bg-page`，侧栏与顶栏直接落在画布上）→ 舞台（`--stage-*`，主区与停靠检查器的圆角面板）→ 卡片（`--card-*`，内高光 + 投影，头部带 `--card-head-bg`）→ 浮层（Dialog、菜单、Toast，`--overlay-*` + 背景模糊）。组件只读组件级变量，主题只改语义层。
- **页头**：PageScaffold 是页面的锚点——眉题（带航迹短线）、标题、说明、右侧操作、可选 `meta`；hero 变体加光晕、颗粒与等高线。
- **动效**（`styles/motion.css`，全部尊重 prefers-reduced-motion）：路由切换 `animate-view-in`（AppShell 以模块 id 为 key）、列表与栅格 `stagger`（步长 `--motion-stagger-step`）、展开 `animate-disclosure-in`、分步 `animate-step-in`、状态灯 `animate-breathe`；侧栏只有一个滑动的选中指示器（useLayoutEffect 直接写样式，不触发重渲染）；对话框与气泡用弹簧曲线。
- **渐进式披露**：主视图只放浏览和高频决策；新建、编辑、导入、轮换、危险与确认流程进 Dialog / 分步对话框；条件、高级、可选字段默认收起。高频轻量的筛选与开关可以内联。
  - 基础：`Disclosure`（原生 details/summary，framed 为独立卡片，否则为表单内的“高级”行）、`OtpField`（六格验证码，一个真实输入框）、`Select variant="filter"`（“标签 · 值”胶囊）。
  - 复合：`FilterBar`（搜索 + 内联筛选 + “更多筛选”）、`StatBand` / `BandSurface`（一条连续的指标带，取代一排独立小卡）、`SectionHeader`、`EmptyState`（图标方块 + 等高线，`size="sm"` 用于卡片内；不再用虚线框）。

## 5. 窄屏形态

- **Dialog**：默认（`<640px`）从底部升起成抽屉，带把手条与 `safe-area-inset-bottom`；`narrow:` 及以上仍是居中浮层。
- **DataTable**：窄屏改为卡片列表（`priority`: primary / secondary / meta / omit）；宽屏仍是表头带 + 行。
- **CommandPalette**：窄屏贴顶全宽圆角抽屉；宽屏居中。
- **顶栏**：窄屏只留汉堡、当前页、搜索、通知、更多、账号；语言 / 主题 / 检查器收进「更多」。
- **到期时间线**：窄屏竖列表，宽屏水平轴。
