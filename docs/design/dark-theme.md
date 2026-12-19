# 五套主题与光学材质规范

本文档定义 `AirCLI-Web` 五套界面主题（`light`、`dark`、`glass`、`violet`、`slate`）的色彩层次、光学材质与对比度基线，并与 [`src/styles/tokens.css`](../../src/styles/tokens.css) 及 [`src/styles/materials.css`](../../src/styles/materials.css) 保持唯一真相源同步。

## 1. 主题矩阵（零向后兼容旧主题）

| 顺序 | 主题 ID | 名称 | 定位与氛围 | 深浅色归属 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `light` | 浅色（Light） | 柔和云白与浅靛灰底面 + 高对比度主色，面向高亮度办公环境 | 浅色 |
| 2 | `dark`（默认） | 深色（Dark） | 深空黑曜石底面 + 蓝紫极光光带 + 冰蓝高光，精密运维主战场 | 深色 |
| 3 | `glass` | 玻璃（Glass） | 亮色 Apple Liquid Glass / visionOS 风格通透光学玻璃：日光天蓝 / 薄荷青 / 冰川白 / 暖日光光斑画布（零紫色）+ 高通透亮白玻璃 + 深墨文字 | 浅色 |
| 4 | `violet` | 紫暗（Violet） | 微紫黑曜石底面与薰衣草高光（保留供对比预览） | 深色 |
| 5 | `slate` | 冷灰暗（Slate） | 偏蓝灰暗底与冰川冷光发丝边（保留供对比预览） | 深色 |

`ui.theme = "system"` 跟随系统 `prefers-color-scheme`：深色映射至 `dark`，浅色映射至 `light`。

## 2. 色彩与对比度基线

- **90% 中性阶 + 10% 品牌焦边**：正文与长表格保持高对比度中性暗灰/浅灰；`--brand-ribbon-start` / `--brand-ribbon-mid` / `--brand-highlight` 精准用于主操作、焦点光边、选中态与品牌加载器。
- **状态语义色**：成功（`--color-success`）、告警（`--color-warning`）、危险（`--color-danger`）、信息（`--color-info`）与品牌蓝紫保持清晰色相隔离，确保排障信号一秒可辨。
- **WCAG 对比度**：主文本 `--color-text-primary` ≥ 11:1，次文本 `--color-text-secondary` ≥ 6:1，按钮实心主色与 `--color-text-on-accent` ≥ 4.5:1。

## 3. 光学材质与玻璃层级（`src/styles/materials.css`）

选择器保持扁平，状态与变体统一使用 `data-state` / `data-tone` / `data-theme`：

- `[data-theme="glass"]` 亮色分层光学玻璃体系（纯 CSS，零新增依赖；`glass` 归入亮色语义：`color-scheme: light`，不在 `@custom-variant dark` 与 `isDarkTheme()` 中）：
  - **底层固定明亮光场画布**（`[data-app-shell]`）：日光天蓝、薄荷青、冰川白与暖日光高光组成的多层径向光斑，固定于视口底层，为上层半透明玻璃提供可透出的色彩；
  - **超薄外壳层**（侧边栏 / 顶栏 / 状态栏）：亮白 `rgb(255 255 255 / 0.34–0.38)` + `backdrop-filter: blur(28px–36px) saturate(190%–200%)` + 半透明亮白描边；
  - **主舞台**（`#main`）：极淡亮白 `rgb(255 255 255 / 0.10)`，不叠加 `backdrop-filter`，避免成为卡片的 backdrop root；
  - **常规光学玻璃层**（卡片 / 聚光卡 / 英雄面板）：亮白 `rgb(255 255 255 / 0.40–0.44)` + `backdrop-filter: blur(32px) saturate(200%)` + 顶部 / 左侧 1px 镜面高光边、斜向光学光泽层与柔和冷蓝弥散阴影；
  - **吸顶工具栏**：亮白 `rgb(255 255 255 / 0.46)` + `blur(30px) saturate(200%)`；
  - **厚光学玻璃浮层**（弹层 / 下拉菜单 / 抽屉）：亮白 `rgb(255 255 255 / 0.74)` + `backdrop-filter: blur(40px) saturate(210%)`；
  - 文字为深墨色（`#0f172a` / `#334155` / `#475569`），状态色采用亮底加深值，保证通透玻璃上 WCAG AA；
  - 选型说明：`backdrop-filter: url(#SVG feDisplacementMap)` 边缘折射仅 Chromium 可用（Safari 长期缺陷、Firefox 不绘制），`liquid-glass-react` 等组件库同样受此限制且需包裹改造现有组件，故采用三引擎一致的纯 CSS 多层光学方案；
  - 在 `@supports not (backdrop-filter: blur(1px))` 与 `@media (prefers-reduced-transparency: reduce)` 下自动退化为高不透明度实色。
- `surface-stage`：主舞台画布底面（`--stage-bg` + `--brand-aurora-field`）。
- `surface-hero`：主焦点舞台卡片（`--surface-hero-bg` + `--brand-edge-glow` 边框 + 顶部高光内影）。
- `surface-chamfer` / `surface-chamfer-sm`：精密切角多边形裁剪，用于边缘网关、Hub 控制器、焦点面板等关键舞台。
- `hairline-top`：顶部居中渐变 1px 发丝线。
- `material-glass`：带 `backdrop-filter` 的焦点磨砂层。
- `material-glow` / `material-noise` / `material-contour`：页头光晕、微粒噪点与等高线纹理。
