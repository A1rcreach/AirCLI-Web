# 暗色、亮色与玻璃主题视觉规范

本文档定义 `AirCLI-Web` 三套主题（`dark`、`light`、`glass`）的色彩、材质、对比度与表面层次规范，并与 [`src/styles/tokens.css`](../../src/styles/tokens.css) 及 [`scripts/contrast.py`](../../scripts/contrast.py) 保持严格同步。品牌标识与字体排印参见 [brand.md](./brand.md)，完整令牌见 [tokens.md](./tokens.md)。

## 1. 暗色视觉系统基准与取舍

结合精密效率类暗色工程界面（Linear、Vercel Geist、Raycast）的共性实践，控制台界面确立以下核心设计原则：

| 视觉维度 | 业界共性实践 | AirCreach 规范取舍 |
| :--- | :--- | :--- |
| **页面画布** | 避开纯黑 `#000000`，采用极低明度冷调近黑（`#07080a` – `#0a0a0a`） | 暗色主题画布底色采用 `#07080a`，舞台层为 `#0c0d10` |
| **表面层级** | 相邻表面阶梯差控制在 2%–4% 明度差，层级主要依赖明度与极细微光感而非重投影 | 划分四层表面：画布 (`page`) → 舞台 (`stage`) → 卡片 (`surface`) → 抬升/浮层 (`raised` / `overlay`) |
| **文字阶梯** | 避免刺眼纯白，主文字偏柔和微冷，次级文字明显拉开灰度差 | 暗色主文字 `#f1f2f4`、次文字 `#a3a7b0`、三级辅助文字 `#868b95` |
| **边界刻画** | 1px 半透明白色描边，坚持「每条分割线只绘制一次」防止交叠发亮 | 采用 1px 网格间隙或单边边框（暗色 `6.5% / 10% / 16%` 透明白） |
| **品牌强调色** | 区分实心按钮底色与文字强调色，避免过高饱和度刺眼 | 以 AirCreach 自有的「航迹青」`#3dd6e6` 为标识主色（深底配墨色字 `#041417`），与主流产品的靛蓝/蓝/红明显区分 |
| **状态色系** | 低于全饱和度、偏明亮可读，搭配约 12% 透明度同色浅底 | 成功使用黄绿 `#57d67f`，信息使用蓝色 `#7ab0ff`，均与航迹青保持 ≥30° 色相间隔 |
| **聚焦环** | 双环结构：内圈使用当前表面/画布底色隔开，外圈使用高对比焦点色 | 采用 `0 0 0 2px var(--color-bg-page), 0 0 0 4px var(--color-focus)` |

## 2. 毛玻璃材质与退化策略

| 参数项 | 规范取值 | 说明 |
| :--- | :--- | :--- |
| **模糊半径** | 浮层/菜单 `16px`（`--blur-md`）；玻璃主题主面板 `--surface-blur: 18px`，毛玻璃容器 `--material-glass-blur: 22px` | 严禁在大批量表格行或重复卡片上滥用模糊；仅用于固定外壳、顶栏与浮层 |
| **饱和度补偿** | `saturate(1.6)`（`--blur-saturate`） | 防止高频背景模糊后色彩发灰失真 |
| **顶部内高光** | `inset 0 1px 0 0 var(--color-border-highlight)` | 模拟顶部环境光边缘折射，赋予面板物理厚度感 |
| **兼容性与辅助退化** | `@supports not (backdrop-filter: ...)` 与 `@media (prefers-reduced-transparency: reduce)` | 自动关闭模糊并将半透明底色回退为高不透明度实色深蓝灰（`#0b1a1e` / `rgb(22 23 27 / 0.96+)`），保证无模糊下的文本对比度 |

```css
.glass {
  background: var(--material-glass-bg);
  -webkit-backdrop-filter: blur(var(--material-glass-blur)) saturate(var(--blur-saturate));
  backdrop-filter: blur(var(--material-glass-blur)) saturate(var(--blur-saturate));
  border: 1px solid var(--material-glass-border);
  box-shadow: var(--shadow-inset-highlight);
}
```

## 3. 渐变光晕与防色带噪点

- **光晕氛围**：冷调航迹青主光晕（左上）与暖调破晓杏副光晕（对角）构成环境基底，用于登录页、概览 Hero 及大型浮层后方；信息密集型表格、日志流与表单内部禁止叠加光晕以免干扰阅读。
- **SVG 细颗粒噪点**：通过内联 `data:image/svg+xml`（`feTurbulence`，`fractalNoise`，`baseFrequency="0.8"`，`numOctaves="3"`，160×160 无缝平铺）在底层叠加坡度极低的颗粒层（暗色 `2.5%` `overlay`、玻璃 `4.5%` `soft-light`、浅色关闭为 `0`），配合 `oklab` 色彩空间渐变插值消除 8-bit 显示器下的暗部色带（banding）。

## 4. 三套主题核心令牌对照（对应 `src/styles/tokens.css`）

### 4.1 暗色主题（`[data-theme="dark"]`，默认主推）

| 令牌 | 取值 | 用途 |
| :--- | :--- | :--- |
| `--color-bg-page` | `#07080a` | 最底层页面画布、侧栏背景 |
| `--color-bg-stage` | `#0c0d10` | 主内容舞台容器背景 |
| `--color-bg-surface` | `#121317` | 卡片、输入框与表格面板 |
| `--color-bg-raised` | `#18191e` | 次级按钮、抬升分组卡片 |
| `--color-bg-overlay` | `#1e2025` | 弹窗、下拉菜单、提示气泡浮层 |
| `--color-text-primary` / `-secondary` / `-tertiary` / `-disabled` | `#f1f2f4` / `#a3a7b0` / `#868b95` / `#4d5159` | 四级文本明度阶梯 |
| `--color-accent-text` / `--color-accent-solid` | `#3dd6e6` / `#3dd6e6`（配 `--brand-ink: #041417`） | 强调文字与主按钮 |
| `--color-success` / `--color-warning` / `--color-danger` / `--color-info` | `#57d67f` / `#f2b544` / `#ff6b6e` / `#7ab0ff` | 四类状态色 |
| `--color-focus` | `#7ce8f2` | 键盘焦点外环颜色 |

### 4.2 亮色主题（`[data-theme="light"]`）

| 令牌 | 取值 | 用途 |
| :--- | :--- | :--- |
| `--color-bg-page` / `-stage` / `-surface` | `#f1f2f4` / `#fafafb` / `#ffffff` | 浅灰画布衬托纯白卡片与舞台层级 |
| `--color-text-primary` / `-secondary` / `-tertiary` / `-disabled` | `#16171a` / `#555a63` / `#646973` / `#a8acb3` | 高可读性深灰阶梯 |
| `--color-accent-text` / `--color-accent-solid` | `#086a78` / `#0a7584`（配纯白 `#ffffff`） | 白底加深青以保证 AA 对比度 |
| `--color-success` / `--color-warning` / `--color-danger` / `--color-info` | `#187a3c` / `#8a5a00` / `#c4252c` / `#2a5fcc` | 浅底四类状态色 |
| `--color-focus` | `#0a7584` | 深青焦点外环 |

### 4.3 玻璃主题（`[data-theme="glass"]`）

| 令牌 | 取值 | 用途 |
| :--- | :--- | :--- |
| `--color-bg-page` | `#031015` | 深海青基底与多层 `radial-gradient` 极光背景 |
| `--color-bg-stage` / `-surface` / `-raised` / `-overlay` | `rgb(2 14 18 / 0.42)` / `rgb(168 240 232 / 0.055)` / `rgb(168 240 232 / 0.085)` / `rgb(8 30 36 / 0.78)` | 通透半透明表面体系 |
| `--color-text-primary` / `-secondary` / `-tertiary` / `-disabled` | `#f3fbfb` / `#c3d6d8` / `#9fb6b9` / `#5a6e72` | 极光亮区仍保持清晰对比的冷白阶梯 |
| `--color-accent-text` / `--color-accent-solid` | `#6fe6f0` / `#3dd6e6`（配 `--brand-ink: #041417`） | 亮青强调文字与航迹青实心按钮 |
| `--color-success` / `--color-warning` / `--color-danger` / `--color-info` | `#62e08a` / `#ffc9a8` / `#ff8f8f` / `#8bbcff` | 玻璃主题状态色 |
| `--color-focus` | `#a8f0e8` | 云雾亮青焦点环 |

## 5. WCAG 2.2 AA 对比度基线（`scripts/contrast.py` 实测）

要求：所有可阅读正文与状态文字对比度 **≥ 4.5:1**，非文字焦点环与边界控件 **≥ 3.0:1**；`text-disabled` 仅用于不可用/占位状态，不承载必读信息。调整任何背景或前景令牌后，须运行 `python scripts/contrast.py` 重新校验并更新下表。

### dark

| 文字变量 | 色值 | page `#07080a` | stage `#0c0d10` | surface `#121317` | overlay `#1e2025` |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `text-primary` | `#f1f2f4` | 17.89 | 17.35 | 16.57 | 14.55 |
| `text-secondary` | `#a3a7b0` | 8.31 | 8.06 | 7.70 | 6.76 |
| `text-tertiary` | `#868b95` | 5.86 | 5.68 | 5.43 | 4.77 |
| `text-disabled` | `#4d5159` | 2.52 | 2.44 | 2.33 | 2.05 |
| `accent-text` | `#3dd6e6` | 11.41 | 11.07 | 10.57 | 9.28 |
| `success` | `#57d67f` | 10.81 | 10.48 | 10.02 | 8.79 |
| `warning` | `#f2b544` | 10.94 | 10.61 | 10.14 | 8.90 |
| `danger` | `#ff6b6e` | 7.23 | 7.01 | 6.70 | 5.88 |
| `info` | `#7ab0ff` | 9.05 | 8.77 | 8.38 | 7.36 |

- `accent-solid` 按钮：`#041417` on `#3dd6e6` = **10.70**
- 焦点色 `#7ce8f2`（≥ 3.0）：page **14.01**，stage **13.59**，surface **12.98**，overlay **11.39**

### light

| 文字变量 | 色值 | page `#f1f2f4` | stage `#fafafb` | surface `#ffffff` | overlay `#ffffff` |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `text-primary` | `#16171a` | 16.00 | 17.18 | 17.92 | 17.92 |
| `text-secondary` | `#555a63` | 6.19 | 6.65 | 6.93 | 6.93 |
| `text-tertiary` | `#646973` | 4.92 | 5.28 | 5.51 | 5.51 |
| `text-disabled` | `#a8acb3` | 2.03 | 2.18 | 2.28 | 2.28 |
| `accent-text` | `#086a78` | 5.61 | 6.02 | 6.28 | 6.28 |
| `success` | `#187a3c` | 4.82 | 5.18 | 5.40 | 5.40 |
| `warning` | `#8a5a00` | 5.29 | 5.68 | 5.93 | 5.93 |
| `danger` | `#c4252c` | 5.14 | 5.52 | 5.76 | 5.76 |
| `info` | `#2a5fcc` | 5.20 | 5.58 | 5.82 | 5.82 |

- `accent-solid` 按钮：`#ffffff` on `#0a7584` = **5.40**
- 焦点色 `#0a7584`（≥ 3.0）：page **4.82**，stage **5.17**，surface **5.40**，overlay **5.40**

### glass

| 文字变量 | 色值 | page `#031015` | surface `#0c1c21` | surface-on-glow `#12343a` | overlay `#092127` |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `text-primary` | `#f3fbfb` | 18.37 | 16.62 | 12.68 | 15.89 |
| `text-secondary` | `#c3d6d8` | 12.79 | 11.57 | 8.83 | 11.07 |
| `text-tertiary` | `#9fb6b9` | 9.06 | 8.20 | 6.25 | 7.84 |
| `text-disabled` | `#5a6e72` | 3.59 | 3.25 | 2.48 | 3.11 |
| `accent-text` | `#6fe6f0` | 13.09 | 11.84 | 9.03 | 11.33 |
| `success` | `#62e08a` | 11.52 | 10.43 | 7.95 | 9.97 |
| `warning` | `#ffc9a8` | 13.02 | 11.77 | 8.98 | 11.26 |
| `danger` | `#ff8f8f` | 8.80 | 7.96 | 6.07 | 7.61 |
| `info` | `#8bbcff` | 9.86 | 8.92 | 6.80 | 8.53 |

- `accent-solid` 按钮：`#041417` on `#3dd6e6` = **10.70**
- 焦点色 `#a8f0e8`（≥ 3.0）：page **14.97**，surface **13.54**，surface-on-glow **10.33**，overlay **12.95**
