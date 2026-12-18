# AirCreach 品牌识别与排印规范

产品名称：**AirCreach**；命令行工具名：`airctl`（仅作 CLI 命令标识出现）。本文档定义网页控制台的品牌视觉系统，主题颜色与对比度规范见 [dark-theme.md](./dark-theme.md)，令牌定义见 [`src/styles/tokens.css`](../../src/styles/tokens.css)，品牌图形引擎位于 `src/brand/` 与 `src/assets/brand/`。

## 1. 品牌意象

**AirCreach** 由 **air**（轻盈、通透、克制）与 **reach**（延伸、触及、远程可达）构成，核心视觉意象为**高空航迹**：从近黑背景划出的一道清晰冷光尾迹，连接控制台与每一台托管节点与服务。

品牌气质基调：**通透、精准、从容**——以明度层次与细边框塑造空间感，避免高饱和霓虹炫光或繁杂装饰。

## 2. 品牌色彩体系

### 2.1 主品牌色：航迹青（Contrail Cyan）

| 令牌 | 色值 | 用途 |
| :--- | :--- | :--- |
| `--brand-contrail` | `#3dd6e6` | 品牌主标识色；暗色与玻璃主题实心主按钮及暗色强调文字 |
| `--brand-contrail-bright` | `#6fe3ee` | 暗底悬停高光与玻璃主题强调文字 |
| `--brand-contrail-deep` | `#0a7584` | 亮色主题实心按钮底色（配纯白文字）与聚焦环 |
| `--brand-ink` | `#041417` | 航迹青实心按钮上的深墨色文字 |

### 2.2 辅色与冷暖双光

- **云雾（`--brand-mist: #a8f0e8`）**：航迹青向高亮过渡的中间色，用于品牌渐变中段、玻璃主题边框及焦点光效。
- **破晓杏（`--brand-dawn: #ffc9a8`）**：仅作气氛点缀（品牌渐变终点、对角副光晕、徽标节点外环），与警告状态色区分，不承载业务告警语义（玻璃主题下单独映射为对应状态值）。
- **状态色隔离**：成功（`#57d67f`）偏向黄绿，信息（`#7ab0ff`）偏向蓝色，与航迹青维持 ≥ 30° 色相间隔以防视觉混淆。

### 2.3 品牌强调对比度摘要（WCAG 2.2 AA）

完整对比度矩阵见 [dark-theme.md](./dark-theme.md#5-wcag-22-aa-对比度基线scriptscontrastpy-实测)：

| 场景 | 前景 / 背景 | 对比度 |
| :--- | :--- | :---: |
| 暗色主题：强调文字 on 页面底 | `#3dd6e6` / `#07080a` | 11.41 |
| 暗色主题：主按钮文字 on 航迹青 | `#041417` / `#3dd6e6` | 10.70 |
| 亮色主题：强调文字 on 卡片白底 | `#086a78` / `#ffffff` | 6.28 |
| 亮色主题：主按钮白字 on 深青 | `#ffffff` / `#0a7584` | 5.40 |
| 玻璃主题：亮青强调文字 on 最亮光晕卡片 | `#6fe6f0` / `#12343a` | 9.03 |
| 玻璃主题：主按钮文字 on 航迹青 | `#041417` / `#3dd6e6` | 10.70 |

> [!IMPORTANT]
> 航迹青 `#3dd6e6` 在纯白背景上的对比度低于 AA 标准，因此亮色主题必须使用 `--brand-contrail-deep`（`#0a7584`）或 `--color-accent-text`（`#086a78`）。

## 3. 标志、字标与动态母题

- **标志体系（Prism A）**：由 `src/brand/engine/` 参数化生成并与 `src/brand/BrandMark.tsx`、`src/assets/brand/` 静态矢量资产配合，包含静态图标、循环光效图标、`aircreach` 全小写字标以及小尺寸简化档（`≤ 24px` 为 `small`，`≤ 64px` 为 `compact`）。系统或账户开启减少动效时自动切换静态形态。
- **视觉母题**：
  - **航迹线**：`1.5px` 细长发光路径（`--brand-trail`），用于登录页、概览 Hero 与航迹加载态（`--motion-duration-trail: 1400ms`）。
  - **节点圆环**：`6px`（`--brand-node-size`）高亮端点配合外圈装饰，用于拓扑链路与状态脉搏。
  - **地形等高线**：`28px` 间距、低不透明度（`0.06`）同心弧线作为概览 Hero 与空状态背景纹理，信息密集表格与日志区内不使用背景纹理。
  - **冷暖双光晕**：左上航迹青主光晕 + 对角破晓杏副光晕，在亮色主题下自动大幅衰减以保持纸面洁净。

## 4. 内置字体与排印规范

所有字体均通过 `@fontsource` / `@fontsource-variable` 包随工程构建内嵌，由 `scripts/gen-fonts.mjs` 生成 [`src/styles/fonts.css`](../../src/styles/fonts.css) 并在 [`src/app/fonts.ts`](../../src/app/fonts.ts) 统一加载，全部采用 `woff2` 与 `font-display: block`，不发外部 CDN 请求，亦不调用 `local()` 系统字体。

### 4.1 字体选型与度量对齐

| 字体别名 / 家族 | 源文件来源（SIL OFL 1.1） | 覆盖用途 |
| :--- | :--- | :--- |
| `IBM Plex Sans Variable` + `AC CJK Text` | `@fontsource-variable/ibm-plex-sans` + `@fontsource-variable/noto-sans-sc` | 正文、导航、表格、表单与控件默认字体；数字等宽利于纵列对齐 |
| `Sora Variable` + `AC CJK Display` | `@fontsource-variable/sora` + `@fontsource-variable/noto-sans-sc` | 页面主标题与统计看板数字（配合 `tabular-nums`） |
| `JetBrains Mono Variable` + `AC CJK Mono` | `@fontsource-variable/jetbrains-mono` + `@fontsource-variable/noto-sans-sc` | 命令、路径、Unit 名称、指纹、日志与状态栏 |
| `Smiley Sans`（得意黑） | `@fontsource/smiley-sans` | 仅用于大字号品牌主标语（`type-brand`），不进入表格与正文 |

为避免中英混排时中文默认行盒撑高引起基线跳动，`fonts.css` 对 `AC CJK Text`、`AC CJK Display` 与 `AC CJK Mono` 分别通过 `ascent-override`、`descent-override` 与 `line-gap-override` 对齐各自搭配的拉丁字体纵向度量，保持 `size-adjust: 100%`。自动化测试（`src/styles/fonts.test.ts`）持续校验 `tokens.css` 与 `fonts.css` 不含系统字体 fallback 或 `local()` 引用。
