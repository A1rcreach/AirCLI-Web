# 设计令牌规范

本文档定义 `AirCLI-Web` 的完整设计令牌体系，对应源文件 [`src/styles/tokens.css`](../../src/styles/tokens.css) 与 [`src/styles/theme.css`](../../src/styles/theme.css)。

## 1. 分层模型

设计令牌分为三层，组件实现仅引用语义变量或组件变量，不得直接硬编码调色板十六进制值：

1. **原始调色板与品牌令牌（`--raw-*` / `--palette-*` / `--brand-*`）**：覆盖 `light` / `dark` / `glass` / `violet` / `lumen` / `slate` 六套主题，每套主题完整定义 `--brand-ribbon-start/mid/end`、`--brand-highlight`、`--brand-orbit-line`、`--brand-star-glow`、`--brand-aurora-field`、`--brand-edge-glow`（由 `src/architecture.test.ts` 自动校验）。
2. **语义令牌（`--color-*` / `--shadow-*` / `--material-*`）**：表达明确界面语义（页面画布、主舞台、卡片、文字层级、状态反馈、聚焦环、材质）。切换主题时仅替换语义令牌取值。
3. **组件令牌（`--button-*` / `--card-*` / `--stage-*` / `--overlay-*` / `--sidebar-*`）**：在语义令牌基础上微调组件视觉细节。

## 2. 排版与字号阶梯

### 2.1 字体族

由 `scripts/gen-fonts.mjs` 生成 [`src/styles/fonts.css`](../../src/styles/fonts.css) 并通过 [`src/app/fonts.ts`](../../src/app/fonts.ts) 引入，内嵌于构建产物，不依赖外部 CDN：

| 令牌 | 字体栈 | 用途 |
| :--- | :--- | :--- |
| `--font-display` | `"Sora Variable", "AC CJK", sans-serif` | 页面标题与数字指标 |
| `--font-brand` | `"Sora Variable", "AC CJK", sans-serif` | 登录页主标语与品牌展示 |
| `--font-sans` | `"IBM Plex Sans Variable", "AC CJK", sans-serif` | 正文、表单标签与控件文案 |
| `--font-mono` | `"JetBrains Mono Variable", "AC CJK", monospace` | 代码、指纹、日志与终端输出 |

### 2.2 字号与行高变量

字号通过 `--font-scale`（由系统/账户设置 `ui.font_scale` 写入根元素）等比缩放：

| 变量 | 基准计算式 |
| :--- | :--- |
| `--font-size-2xs` | `calc(11px * var(--font-scale))` |
| `--font-size-xs` | `calc(12px * var(--font-scale))` |
| `--font-size-sm` | `calc(13px * var(--font-scale))` |
| `--font-size-md` | `calc(14px * var(--font-scale))` |
| `--font-size-lg` | `calc(16px * var(--font-scale))` |
| `--font-size-xl` | `calc(20px * var(--font-scale))` |
| `--font-size-2xl` | `calc(24px * var(--font-scale))` |
| `--font-size-3xl` | `calc(32px * var(--font-scale))` |
| `--font-size-4xl` | `calc(44px * var(--font-scale))` |

行高、字重与字距基线：

- 行高：`--line-height-tight: 1.2`、`--line-height-snug: 1.35`、`--line-height-normal: 1.5`
- 字重：`--font-weight-regular: 400`、`--font-weight-medium: 500`、`--font-weight-semibold: 600`
- 字距：`--letter-spacing-tight: -0.006em`、`--letter-spacing-display: -0.02em`、`--letter-spacing-wordmark: 0.01em`、`--letter-spacing-caps: 0.06em`

### 2.3 排版工具类

定义于 [`src/styles/theme.css`](../../src/styles/theme.css)：

| 工具类 | 字体与字号 | 字重 / 特性 | 用途 |
| :--- | :--- | :--- | :--- |
| `type-display` | `--font-display` / `--font-size-4xl` | `600`，`--line-height-tight` | Hero 级大展示标题 |
| `type-brand` | `--font-brand` / `clamp(2rem, 1.2rem + 1.6vw, 2.75rem)` | `400`，`--line-height-tight` | 品牌主视觉文案 |
| `type-headline` | `--font-display` / `--font-size-2xl` | `600`，`--line-height-tight` | 一级页面主标题 |
| `type-title` | `--font-display` / `--font-size-lg` | `600`，`--line-height-snug` | 卡片或抽屉标题 |
| `type-section` | `--font-display` / `--font-size-md` | `600`，`--line-height-snug` | 分组标题与二级区块标题 |
| `type-body` | `--font-sans` / `--font-size-md` | `400`，`--line-height-normal` | 默认正文 |
| `type-label` | `--font-sans` / `--font-size-sm` | `500`，`--line-height-snug` | 表单标签与控件文案 |
| `type-caption` | `--font-sans` / `--font-size-xs` | `400`，`--line-height-snug` | 辅助说明与时间戳 |
| `type-overline` | `--font-sans` / `--font-size-2xs` | `600`，`uppercase`，`0.06em` | 导航分组标签、角标头 |
| `type-code` | `--font-mono` / `--font-size-sm` | `"calt" 0, "zero" 1` | 技术标识、路径、命令与指纹 |
| `type-metric` | `--font-display` / `--font-size-3xl` | `600`，`tabular-nums` | 统计看板大号数字 |

## 3. 间距、圆角、阴影与层级

- **间距基数**：`--spacing: 4px`，阶梯 `--space-0` 至 `--space-16`（`0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64` px）。列表行垂直内边距 `--row-py` 默认 `8px`（`--space-2`），紧凑密度（`data-density="compact"`）下切换为 `4px`（`--space-1`）。
- **圆角**：`--radius-xs: 4px`、`--radius-sm: 6px`、`--radius-md: 8px`、`--radius-lg: 12px`、`--radius-xl: 16px`、`--radius-full: 9999px`。
- **模糊半径**：`--blur-sm: 8px`、`--blur-md: 16px`、`--blur-lg: 24px`；毛玻璃统一饱和度 `--blur-saturate: 1.6`。
- **Z-index 层级**：`--z-base: 0`、`--z-sticky: 10`、`--z-shell: 20`、`--z-drawer: 90`、`--z-overlay: 100`、`--z-popover: 150`、`--z-toast: 200`、`--z-tooltip: 300`。

## 4. 动效与断点

- **时长**：`instant: 80ms`、`fast: 120ms`、`normal: 200ms`、`slow: 320ms`、`trail: 1400ms`；危险操作按住确认 `--confirm-hold-duration: 1200ms` 为功能安全约束，在 `@media (prefers-reduced-motion: reduce)` 下仍保持 `1200ms`，其余装饰动效时长归零。
- **缓动曲线**：`ease-out: cubic-bezier(0.23, 1, 0.32, 1)`、`ease-in-out: cubic-bezier(0.645, 0.045, 0.355, 1)`、`spring: cubic-bezier(0.34, 1.36, 0.64, 1)`；列表交错步长 `--motion-stagger-step: 45ms`。
- **断点**：`narrow: 640px`、`compact: 960px`、`inspector: 1280px`、`wide: 1600px`（`tokens.css` 与 `src/layout/viewport.ts` 由自动化测试校验一致性）。

## 5. 终端调色板

终端输出窗口固定采用暗色冷调基底（`--term-bg: #070d10`、`--term-fg: #d6e4e8`），标准 ANSI 16 色定义于 `--term-0` 至 `--term-15`，不随页面主题反白，以确保 ANSI 高亮与命令日志在各主题下的辨识度一致。
