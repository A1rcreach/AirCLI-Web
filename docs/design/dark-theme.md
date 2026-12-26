# 六套主题与光学材质规范

本文档定义 `AirCLI-Web` 六套界面主题（`light`、`dark`、`glass`、`violet`、`lumen`、`slate`）的色彩层次、光学材质、Tier C 动态皮肤包与对比度基线，并与 [`src/styles/tokens.css`](../../src/styles/tokens.css)、[`src/styles/materials.css`](../../src/styles/materials.css) 及 [`src/theme/registry.ts`](../../src/theme/registry.ts) 保持唯一真相源同步。

## 1. 主题矩阵

| 顺序 | 主题 ID | 名称 | 定位与氛围 | 深浅色 | 表面模式 / 材质上限 | 动态运行时包 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `light` | 浅色（Light） | 柔和云白与浅靛灰底面 + 高对比度主色，面向高亮度办公环境 | 浅色 | `solid` / Tier 1 | 无（0 KB 额外包体） |
| 2 | `dark`（默认） | 深色（Dark） | 深空黑曜石底面 + 蓝紫极光光带 + 冰蓝高光，精密运维主战场 | 深色 | `solid` / Tier 1 | 无 |
| 3 | `glass` | 玻璃（Glass） | 亮色液态玻璃 / visionOS 风格通透光学玻璃：日光天蓝/薄荷青/冰川白/暖日光光斑画布（零紫色）+ 高通透亮白玻璃 + 深墨文字 | 浅色 | `refractive` / Tier 2 | `packs/glass`（按需懒加载） |
| 4 | `violet` | 紫暗（Violet） | 微紫黑曜石底面与薰衣草高光 | 深色 | `solid` / Tier 1 | 无 |
| 5 | `lumen` | 曜光（Lumen） | 深色高阶光学舞台底面，配备独立 `LumenStage` 光影运行时与 Tier 2 材质预算 | 深色 | `solid` / Tier 2 | `packs/lumen`（按需懒加载） |
| 6 | `slate` | 冷灰暗（Slate） | 偏蓝灰暗底与冰川冷光发丝边，搭配 `calm` 动效预设 | 深色 | `solid` / Tier 1 | 无 |

`ui.theme = "system"` 跟随系统 `prefers-color-scheme`：深色映射至 `dark`，浅色映射至 `light`。

## 2. 色彩与对比度基线

- **90% 中性阶 + 10% 品牌焦边**：正文与长表格保持高对比度中性暗灰/浅灰；`--brand-ribbon-start` / `--brand-ribbon-mid` / `--brand-highlight` 精准用于主操作、焦点光边、选中态与品牌加载器。
- **状态语义色**：成功（`--color-success`）、告警（`--color-warning`）、危险（`--color-danger`）、信息（`--color-info`）与品牌蓝紫保持清晰色相隔离，确保排障信号一秒可辨。
- **WCAG AA 自动化守卫**：`src/architecture.test.ts` 自动校验六套主题核心前景/背景色对（含半透明画布合成）均满足 WCAG AA 对比度下限；主文本 `--color-text-primary` ≥ 11:1，次文本 `--color-text-secondary` ≥ 6:1，按钮实心主色与 `--color-text-on-accent` ≥ 4.5:1。

## 3. 光学材质、玻璃层级与 Tier C 皮肤架构

材质管线由根节点属性驱动，业务组件只消费语义表面，**严禁按具体主题名做条件分支**（由 `src/architecture.test.ts` 守卫）：

- `data-surface-mode`：`solid`（实色）、`frosted`（多层模糊玻璃）、`refractive`（光学折射）。
- `data-material-tier`：`0` 实色/减弱透明降级，`1` 标准光学模糊玻璃，`2` 运行时能力探测后的高阶折射/光影材质（由 `resolveMaterialTier` 统一结合 `reducedTransparency` 与主题 `materialTierCap` 计算）。
- `data-surface`：`chrome | canvas | panel | elevated | overlay` 等语义表面。
- **Tier C 按需皮肤包（`src/theme/types.ts`）**：`ThemePlugin.loadRuntime` 经动态 `import()` 按需加载 `ThemeRuntimeBundle`（可提供独立 `Stage` 背景舞台、受控皮肤槽位 `ThemeSkinMap`：`button` / `card` / `overlay` / `sidebarChrome` / `topbarChrome` 及硬件探测 `probeMaterialTier`）。皮肤层仅渲染视觉壳，权限、ARIA、键盘与确认安全全权归 Headless 原语负责；注册与懒加载边界严格收口在 `src/theme/`。

`glass` 归入亮色语义（`color-scheme: light`）：`GlassStage` 挂载日光光场与微距颗粒，仅在 Tier 2 挂载全局 SVG 滤镜并对悬浮壳层启用 `feDisplacementMap` 液体折射；Tier 0 在减弱透明或能力不足时退回高不透明度实色。`lumen` 懒加载 `LumenStage` 与专属样式包。

其余表面工具类：

- `surface-stage`：主舞台画布底面（`--stage-bg` + `--brand-aurora-field`）。
- `surface-hero`：主焦点舞台卡片（`--surface-hero-bg` + `--brand-edge-glow` 边框 + 顶部高光内影）。
- `surface-chamfer` / `surface-chamfer-sm`：精密切角多边形裁剪，用于边缘网关、Hub 控制器、焦点面板等关键舞台。
- `hairline-top`：顶部居中渐变 1px 发丝线。
- `material-glass`：带 `backdrop-filter` 的焦点磨砂层。
- `material-glow` / `material-noise` / `material-contour`：页头光晕、微粒噪点与等高线纹理。
