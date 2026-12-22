# 组件架构与目录规范

`AirCLI-Web` 的 UI 组件严格按职责分层组织，确保底层控件可复用、平台能力解耦、业务模块之间零横向耦合。

## 1. 组件分层体系

| 层级 | 目录 | 职责定义 | 依赖边界 |
| :--- | :--- | :--- | :--- |
| **基础组件** | `src/components/base/` | 与业务无关的通用原子与表单控件，仅消费设计令牌与基础文案 | 仅可依赖 Radix UI、设计令牌与 `i18n` |
| **复合组件** | `src/components/composite/` | 组合基础组件并接入平台语义（权限、错误信封、命令面板、筛选栏）的通用交互模块 | 依赖 `base/`、`access/`、`control/`、`i18n/` |
| **图表组件** | `src/components/charts/` | 基于 ECharts 与 SVG 的遥测折线、月度流量柱状图与迷你趋势线封装 | 依赖 `echarts`、设计令牌与主题上下文 |
| **布局组件** | `src/layout/` | 视口级应用外壳、导航框架、页面骨架与滚动容器，不含业务逻辑 | 依赖 `routing/` 抽象接口、`base/`、`access/` |
| **业务模块** | `src/modules/<模块>/` | 对应具体运维域的页面、详情视图、对话框与数据源适配层 | 可依赖上述四层；**禁止业务模块之间相互引用** |

### 1.1 基础组件清单（`src/components/base/`）

- 操作与确认：`Button`、`ConfirmButton`（点击确认气泡）、`HoldToConfirmButton`（长按进度条确认）、`TypeToConfirmButton`（输入对象名确认）
- 表单与输入：`TextField`、`Select`（含筛选胶囊变体）、`Segmented`、`Switch`、`Checkbox`、`OtpField`（六位验证码单输入控件）、`ListField`（多行文本列表输入）、`FieldFrame`（字段标签、说明与错误的外框）
- 展示与反馈：`Card`（`CardHeader`、`CardBody`、`CardFooter`）、`Badge`、`Tooltip`（`TooltipProvider`）、`Dialog`、`ToastProvider`（经 `useToast` 发出提示）、`Skeleton`、`Kbd`、`Disclosure`

设置项的列表类控件 `PatternListControl`、`OrderedListControl`、`SequenceListControl` 属于设置系统，位于 `src/settings/`。

### 1.2 复合组件（`src/components/composite/`）

- **状态与操作封装**：`ActionButton`（串联业务 `blocked` 原因 → 权限快照 `evaluate` → 三级确认手势）、`InlineError`（就地渲染 `AIR-*` 错误码、本地化标题及请求 ID）、`ErrorCallout`、`ResourceView`、`EmptyState`
- **信息检索与浏览**：`CommandPalette`、`FilterBar`、`SearchInput`、`SectionHeader`、`TabLinks`、`StatBand`（`BandSurface`）、`Metric`、`Fields`、`DetailSection`（`DangerZone`）、`DataTable`、`EntryLabel`、`Time`
- **文本与标识**：`HashText`、`FingerprintText`、`CommitTextField`
- **框架与终端**：`ImmersiveFrame`（`ImmersiveToggle`）、`TerminalView`、`NodeScopeBanner`

### 1.3 图表组件（`src/components/charts/`）

`EChartBox`（自适应缩放与主题感知容器）、`TelemetryChartGroup`（遥测折线组）、`TrafficBarChart`（流量柱状图）、`StorageDonutChart`（存储占用环形图）、`MiniSparkline`；主题取自 `useChartTheme`。另有纯 SVG 的 `Sparkline`，位于 `src/components/composite/`。

## 2. 源码目录组织

```text
src/
  main.tsx              应用入口：加载内置字体、样式表、Provider 与路由器宿主
  app/                  全局装配：AppProviders、AppFrame、ContractGate、sources 装配、错误/未找到页
  routing/              路由封装层（唯一允许导入 @tanstack/react-router 的目录）与文件路由表
  control/              HTTP / SSE / WebSocket 传输层、契约指纹校验与 Vite 构建集成
  contract/             由 ../AirCLI-CTL 同步生成的契约类型、操作目录、错误码及 CLI 命令表
  access/               权限快照仓库、evaluate() 求值逻辑、页面门禁与无权视图
  session/              登录、登出、会话列表（SessionList）与 401 重定向守卫
  node-scope/           多机作用域上下文（本地节点 / 远端托管节点切换）
  settings/             设置目录、本地首屏缓存、乐观更新及通用设置聚合面板
  events/               应用级 SSE 实时事件流上下文与状态指示
  brand/                AirCreach 参数化品牌图标/字标引擎（Prism A）与 BrandMark
  primitive/            底层原语：键盘分发器（keyboard/）、当前时间钩子（time/）、终端屏幕模型（terminal/）
  layout/               三态应用外壳、顶栏、分组侧栏、HostSwitcher、状态栏、Inspector（已移除 SplitView）
  components/           base / composite / charts 三类组件
  modules/              15 个生产功能模块，含 dashboard（+ 仅开发模式挂载的 showcase 样张模块）
  styles/               tokens.css / theme.css / fonts.css / base.css / materials.css / motion.css
  testing/              全局测试环境初始化与 renderWithProviders 测试装配工具
  api/                  TanStack Query 客户端、查询键与领域查询钩子
  theme/                主题引擎与五套外观（light / dark / glass / violet / slate）
  motion/               动效 Provider、舞台切换、聚光卡片与数字动效
```

## 3. 工程与代码规范

- **禁止杂物目录**：全仓通过 ESLint 与架构测试禁止创建 `common`、`utils`、`helpers`、`misc`、`shared` 目录；辅助模块就近归属至具体语义目录。
- **令牌唯一色彩来源**：`src/components/` 与 `src/layout/` 严禁写死 `#hex` 或 `rgb(...)` 字面色值，所有颜色通过语义变量或 Tailwind 令牌工具类引用（由测试自动化扫描校验）。
- **严格类型与契约驱动**：TypeScript 启用 `strict`、`noUncheckedIndexedAccess`、`noImplicitOverride`、`verbatimModuleSyntax`；操作名（`OpName`）、确认档（`ConfirmTier`）及在线结构体均直接复用 `src/contract/` 导出类型。
- **不可用语义区分**：受权限、离线或只读限制的操作使用 `unavailableReason`（`aria-disabled="true"` + 描述说明）；表单输入缺失或非法校验使用原生 `disabled` 状态或行内提示。
- **表面材质层次与渐进式披露**：页面按画布（`--color-bg-page`）→ 主舞台（`--stage-*`）→ 卡片（`--card-*`）→ 浮层（`--overlay-*`）四层递进；高频浏览与轻量筛选置顶展示，低频新建、编辑、危险删除等次级动作收敛至对话框或分步流程，窄屏下对话框自动适配为底部抽屉形态。
