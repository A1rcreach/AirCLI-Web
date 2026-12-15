# 暗色主题视觉分析与设计计划

本文是 AirCreach 网页前端视觉设计的依据。品牌识别（AirCreach 品牌色、标志、字体、母题）见 [brand.md](brand.md)，本文的强调色、光晕和字体都以它为准。变量表与 `src/styles/tokens.css` 一一对应，改一处必须同步改另一处。完整 token 规范（含本轮扩展的色阶、字体层级、z-index、断点）见 [tokens.md](tokens.md)，总览见 [README.md](README.md)。

**标注约定**

- 【来源】：数值直接取自所列链接（官方文档、官网线上 CSS），抓取日期 2026-12-11。官网 CSS 随时可能变化，以链接为准。
- 【自定】：本项目自己选的值，或从来源推断的经验值，不代表任何产品的官方取值。
- 官网 CSS 多数来自营销站点，不一定等于其应用内取值，只作为设计语言参考。

## 1. 顶级产品暗色设计语言分析

### 1.1 Linear

来源：

- [How we redesigned the Linear UI (part Ⅱ)](https://linear.app/now/how-we-redesigned-the-linear-ui)
- [Welcome to the new Linear（更新日志）](https://linear.app/changelog/2024-03-20-new-linear-ui)
- linear.app 首页线上 CSS（`static.linear.app/web/_next/static/css/*.css` 中的 `[data-theme=dark]` 块）

要点：

- 主题生成：博客说明，主题由三个输入生成（底色、强调色、对比度），在 LCH 色彩空间里推导表面、文字、图标、控件等别名；选 LCH 是因为它在感知上均匀，同样明度的不同色相看起来一样亮。设计探索阶段主要用黑、白的不同透明度表达层级与高度。【来源】
- 背景层级（`--color-bg-level-0..3`）：`#08090a` → `#0f1011` → `#141516` → `#191a1b`，每级只差约 2–3% 明度，非常克制；面板 `--color-bg-panel: #0f1011`。【来源】
- 文字层级：主 `#f7f8f8`、次 `#d0d6e0`、三级 `#8a8f98`、四级 `#62666d`。主文字不是纯白，略偏冷。【来源】
- 边框：既有实色（`#23252a`、`#34343a`），也有半透明白（`#ffffff0d` = 5%、`#ffffff14` = 8%）。分割线 `--color-line-*` 在 `#141515`～`#37393a` 之间。【来源】
- 强调色：`--color-accent: #7170ff`，悬停 `#828fff`，浅底 `--color-accent-tint: #18182f`；品牌底色 `#5e6ad2`（靛蓝）。链接用较亮的 `#828fff`。【来源】
- 焦点环：`--focus-ring-width: 2px`、`--focus-ring-offset: 2px`，颜色取靛蓝 `--color-indigo: #5e6ad2`。【来源】
- 阴影：`--shadow-medium: 0 4px 24px #0003`、`--shadow-high: 0 7px 32px #00000059`，深色下阴影浓但只做辅助。【来源】
- 动效：`--speed-quickTransition: .1s`、`--speed-regularTransition: .25s`；字重用可变字体的 510 / 590（不是 500 / 600）。【来源】
- 其 CSS 里还有 `[data-theme=glass]`：页面底 `#000212`（带一点蓝），表面全部改成半透明白（`#ffffff08`、`#ffffff12`），边框 8%–15% 白，次级文字用 `#b4bcd0` 及其 60% / 40% 透明度。说明"玻璃主题 = 同一套变量换值"的做法在业界可行。【来源】

### 1.2 Vercel（Geist 设计系统）

来源：

- [Geist Colors](https://vercel.com/geist/colors)（官方文档）
- vercel.com 线上 CSS 中 `.dark, .dark-theme` 块

要点：

- 背景只有两个：Background 1 是默认，Background 2 只在需要轻微区分时少量使用。暗色下 Background 1 = `hsl(0 0% 4%)`（≈`#0a0a0a`），Background 2 = `hsl(0 0% 0%)`（纯黑）。注意 Geist 暗色是"次级更黑"。【来源】
- 灰阶 10 级有明确用途：1–3 组件背景（默认 / 悬停 / 按下），4–6 边框（默认 / 悬停 / 激活），7–8 高对比背景，9–10 文字与图标（9 次级，10 主）。暗色值：gray-100 `hsl(0 0% 10%)`、gray-200 12%、gray-400 18%、gray-900 `hsl(0 0% 63%)`（≈`#a1a1a1`）、gray-1000 `hsl(0 0% 93%)`（≈`#ededed`）。纯中性灰，不带色相。【来源】
- 文档规则：默认用实色灰；只有需要透出背景时（阴影、浮层）才用 gray-alpha。"每条边框只画一次"，避免半透明边框重叠处变亮；材质阴影要半透明，不透明阴影会留下灰色光圈。【来源】
- 暗色 gray-alpha：100 = `#ffffff0f`（6%）、200 = `#ffffff17`（9%）、400 = `#ffffff24`（14%）。【来源】
- 强调与状态（暗色）：blue-700 `#0071f6`、blue-900 `#50a8ff`；red-900 `#ff5e63`、amber-900 `#ff9900`、green-900 `#00ca52`。700 号作为实心填充，900 号作为文字色。【来源】
- 焦点环：`--ds-focus-ring: 0 0 0 2px var(--ds-background-100), 0 0 0 4px var(--ds-focus-color)`，暗色下焦点色是 blue-900 `#50a8ff`。即"先一圈背景色隔开，再一圈焦点色"的双环。【来源】
- 边框阴影：`--ds-shadow-border-base: 0 0 0 1px #ffffff25`（暗色），用 box-shadow 代替 border，不占布局。【来源】
- 间距：4px 基数（`--geist-space: 4px`，往上 8 / 12 / 16 / 24 / 32 …）。【来源】

### 1.3 Raycast

来源：raycast.com 首页线上 CSS（`/_next/static/immutable/chunks/*.css`）。没有找到公开的设计系统文档，以下全部来自线上 CSS。

- 灰阶：`--grey-900: #07080a`（页面底）、`--grey-800: #0c0d0f`、`--grey-700: #111214`、`--grey-600: #1b1c1e`、`--grey-500: #2f3031`。【来源】
- 背景层：`--color-bg-100: #101111`、`--color-bg-200: #18191a`、`--color-bg-300: #313133`；边框 `--color-border: #242728`。【来源】
- 文字：主 `#f4f4f6`、次 `#c2c7ca`、三级 `#78787c`、四级 `#5e6366`。【来源】
- 强调与状态都很饱和但偏亮：红 `#ff6363`（品牌红）、蓝 `#57c1ff`、绿 `#59d499`、黄 `#ffc533`，配套"同色 15% 透明度"做浅底（如 `#57c1ff26`）。【来源】
- 毛玻璃：`backdrop-filter: blur(...)` 大量使用，常见 5 / 10 / 15 / 20px；混合模式出现 `plus-lighter`、`soft-light`、`overlay`、`screen`，用于光效叠加。【来源】
- 按钮：主按钮是 82% 不透明白底 + 深色字（`--color-button-bg: #ffffffd0`、`--color-button-fg: #18191a`），即"反色按钮"而不是彩色按钮。【来源】

### 1.4 提炼出的共同规律（对 AirCreach 的结论）

| 维度 | 三家做法 | AirCreach 取舍 |
| --- | --- | --- |
| 页面底 | 都不用纯 `#000`，而是 `#07080a`～`#0a0a0a` 的"近黑"，Linear / Raycast 略偏冷 | 近黑略偏冷：`#08090b`【自定】 |
| 层级 | 每层只差 2%–4% 明度；Linear 4 级、Raycast 3 级；暗色下层级主要靠明度而不是阴影 | 4 级：页面 / 卡片 / 抬升 / 浮层【自定】 |
| 主文字 | 都不用纯白：`#f7f8f8`、`#ededed`、`#f4f4f6` | `#f1f2f4`【自定】 |
| 次文字 | `#d0d6e0` / `#a1a1a1` / `#c2c7ca` | `#a3a7b0`，拉开与主文字的差距【自定】 |
| 边框 | 1px，5%–15% 透明白，或等效实色灰；Geist 强调"只画一次" | 默认用透明白 6% / 10% / 16%【自定】 |
| 强调色 | Linear 靛蓝、Vercel 蓝、Raycast 红；共同点：实心填充用中等明度，文字用更亮一级 | 不跟随三家，用 AirCreach 自有的"航迹青"，分"实心"和"文字"两个值，见 brand.md【自定】 |
| 焦点环 | 2px 宽 + 2px 间隔，Geist 用背景色内圈隔开 | 采用 Geist 双环写法【自定】 |
| 状态色 | 偏亮、低于全饱和，配 12%–15% 透明浅底 | 同上【自定】 |

**强调色为什么不用靛蓝、蓝或红（【自定】推理）：** 靛蓝、蓝、红正好分别是 Linear、Vercel、Raycast 的识别色，照搬就会"像别人"。airctl 的强调色就是 AirCreach 品牌色"航迹青" `#3dd6e6`（理由见 [brand.md](brand.md)）：它在近黑底上明度高（作文字对页面底 11.34:1），实心按钮配深墨色字 `#041417`（10.70:1）而不是白字，这本身也是一个识别点。为避免与品牌色撞色，状态色重新拉开色相：成功往黄绿偏到 `#57d67f`，信息往蓝偏到 `#7ab0ff`。

## 2. 毛玻璃参数

| 参数 | 取值 | 说明 |
| --- | --- | --- |
| 模糊 | 浮层、菜单 `16px`；玻璃主题大面板 `24px`；顶栏 `20px` | 来源参照：Linear 顶栏 `--header-blur: 20px`，也用 `saturate(1.8) blur(20px)`；Raycast 常见 10–20px【来源】。AirCreach 取值【自定】 |
| 饱和度 | `saturate(1.6)` | 防止模糊后颜色发灰，Linear 用 1.8【来源】，取略低值【自定】 |
| 背景透明度 | 深色主题浮层 72%（`rgb(22 23 27 / .72)`）；玻璃主题面板 5% 白 | 低于 60% 时文字可读性受背景影响明显【自定，经验值】 |
| 边框 | 1px，10%–12% 透明白 | 与 Linear glass 的 8%–15% 区间一致【来源】 |
| 顶部内高光 | `inset 0 1px 0 0 rgb(255 255 255 / .08)`（玻璃主题 .14） | 模拟光从上方照来，让面板有厚度【自定】 |

写法：

```css
.glass {
  background: var(--material-glass-bg);
  -webkit-backdrop-filter: blur(var(--material-glass-blur)) saturate(var(--blur-saturate));
  backdrop-filter: blur(var(--material-glass-blur)) saturate(var(--blur-saturate));
  border: 1px solid var(--material-glass-border);
  box-shadow: var(--shadow-inset-highlight);
}
```

**不支持时的退化：** 用 `@supports not (backdrop-filter: blur(1px))` 把 `--material-glass-bg` 改成 94%–97% 不透明的实色，玻璃主题的表面也换成实色深蓝灰（见 tokens.css 末尾）。保证文字对比不依赖模糊。Safari 需要 `-webkit-` 前缀，见 [MDN backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter)。

**性能成本（【自定】经验规则）：**

- 每个带 backdrop-filter 的元素都要对其后方区域重新采样、模糊，面积越大、半径越大越贵；滚动时每帧重算。
- 只用在少量固定元素上：顶栏、侧栏、浮层、命令面板。**不用在列表行、表格单元格这类大量重复的元素上。**
- 模糊半径不超过 24px；同屏叠加的玻璃层不超过 2 层。
- 低端设备或用户开启"减少透明度"时（`prefers-reduced-transparency: reduce`，支持有限），退化为实色。

## 3. 渐变光晕与噪点

### 3.1 光晕用在哪里

| 位置 | 做法 | 主题 |
| --- | --- | --- |
| 概览页顶部（hero） | 一个大号椭圆径向渐变，航迹青 16%（玻璃主题 22%）→ 透明，另一角配破晓杏 6% 的副光晕，放在内容区顶部中间偏上，半径约 60% 视口宽 | 深色淡、玻璃强、浅色极淡 |
| 空状态 | 图标后面一个 160px 左右的小光斑，强调色 12%–18% | 三套都有 |
| 浮层后方 | 命令面板 / 对话框打开时，遮罩下加一层非常淡的强调色光晕，让浮层"浮起来" | 深色、玻璃 |
| 焦点 / 主按钮悬停 | 用 box-shadow 模拟的小光晕（强调色 30%，半径 12px） | 玻璃主题 |

不用在：表格、日志、表单这类信息密集的区域。光晕只做氛围，不承载信息。

写法（【自定】）：

```css
.hero-glow {
  background:
    radial-gradient(60% 50% at 50% 0%, var(--material-glow-color), transparent 70%),
    radial-gradient(40% 40% at 85% 10%, var(--material-glow-secondary), transparent 70%);
}
```

### 3.2 噪点

- 用途：给大面积平滑渐变加细颗粒，一是消除色带（banding），二是增加"材质感"。三家官网 CSS 里没有发现噪点纹理（只发现 `overlay`、`soft-light`、`plus-lighter` 等混合模式用于光效），所以以下全部是【自定】。
- 生成：SVG `feTurbulence` 写成 data URI，不额外请求文件：

```css
.noise::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
  background-size: 160px 160px;
  opacity: var(--material-noise-opacity);
  mix-blend-mode: var(--material-noise-blend);
}
```

| 参数 | 取值 | 理由 |
| --- | --- | --- |
| 类型 | `fractalNoise`，`baseFrequency` 0.7–0.9，`numOctaves` 3 | 颗粒细且均匀，不出现云状斑块 |
| 平铺尺寸 | 160×160px，`stitchTiles='stitch'` | 无缝平铺，尺寸小、生成快 |
| 不透明度 | 深色 2.5%，玻璃 5%，浅色 0（关闭） | 超过 6% 就会被看成"脏" |
| 混合模式 | 深色 `overlay`，玻璃 `soft-light` | soft-light 更柔，适合半透明面板 |
| 位置 | 只放在页面底层和 hero 区，一个伪元素，`pointer-events: none` | 不让每个卡片都叠一层 |

### 3.3 防色带

- 暗色大面积渐变（尤其 8-bit 屏幕上从 18% 到 0%）容易出现台阶。办法：叠噪点（上面那层）；渐变终点不用 `transparent` 的跳变，给 70% 左右的过渡区；渐变色在 `oklab` 里插值（`linear-gradient(in oklab, ...)`）。
- 不把渐变做成背景图片，避免压缩引入色带。

## 4. AirCreach 暗色主题变量表（初稿）

三层结构：

1. **原始值**（`--raw-*`）：调色板，只在主题块内部使用。
2. **语义变量**（`--color-*`、`--shadow-*`、`--material-*`）：表达用途，组件读这一层。
3. **组件变量**（`--button-*`、`--card-*` 等）：只给需要单独调的组件，默认指向语义变量。

与主题无关的尺度（间距、圆角、字体、动效、模糊、布局）放在 `:root`。以下取值全部为【自定】，参照第 1 节的来源区间选定。

### 4.1 原始值（深色）

| 变量 | 值 | 用途 |
| --- | --- | --- |
| `--raw-black-0` | `#08090b` | 页面底 |
| `--raw-black-1` | `#101114` | 卡片 / 面板 |
| `--raw-black-2` | `#16171b` | 抬升（按钮、输入框悬停、选中行） |
| `--raw-black-3` | `#1c1d22` | 浮层（菜单、对话框、提示） |
| `--raw-gray-50` | `#f1f2f4` | 主文字 |
| `--raw-gray-300` | `#a3a7b0` | 次文字 |
| `--raw-gray-500` | `#868b95` | 三级文字（说明、占位） |
| `--raw-gray-700` | `#4d5159` | 禁用文字 |
| `--raw-cyan-400` | `#3dd6e6`（= `--brand-contrail`） | 强调文字、实心强调 |
| `--raw-cyan-300` / `-350` | `#6fe3ee` / `#5ce0ec` | 强调文字悬停 / 实心强调悬停 |
| `--raw-green-400` | `#57d67f` | 成功（往黄绿偏，与品牌青拉开） |
| `--raw-amber-400` | `#f2b544` | 警告 |
| `--raw-red-400` | `#ff6b6e` | 危险 |
| `--raw-blue-400` | `#7ab0ff` | 信息（往蓝偏，与品牌青拉开） |

### 4.2 语义变量（深色）

| 变量 | 值 | 用途 |
| --- | --- | --- |
| `--color-bg-page` | `#08090b` | 页面底、侧栏底 |
| `--color-bg-surface` | `#101114` | 卡片、分区面板 |
| `--color-bg-raised` | `#16171b` | 次按钮、抬升控件 |
| `--color-bg-overlay` | `#1c1d22` | 菜单、对话框、提示 |
| `--color-bg-hover` | `rgb(255 255 255 / .04)` | 悬停（叠在任意层上） |
| `--color-bg-active` | `rgb(255 255 255 / .07)` | 按下、当前导航项 |
| `--color-bg-selected` | `rgb(61 214 230 / .10)` | 选中行 |
| `--color-bg-scrim` | `rgb(0 0 0 / .6)` | 对话框遮罩 |
| `--color-text-primary` | `#f1f2f4` | 标题、正文 |
| `--color-text-secondary` | `#a3a7b0` | 次要信息、表头 |
| `--color-text-tertiary` | `#868b95` | 说明、时间戳、占位符 |
| `--color-text-disabled` | `#4d5159` | 禁用 |
| `--color-text-on-accent` | `#041417`（= `--brand-ink`） | 实心强调色上的文字 |
| `--color-border-subtle` | `rgb(255 255 255 / .06)` | 分割线、卡片边 |
| `--color-border-default` | `rgb(255 255 255 / .10)` | 输入框、浮层边 |
| `--color-border-strong` | `rgb(255 255 255 / .16)` | 悬停边框 |
| `--color-border-highlight` | `rgb(255 255 255 / .08)` | 顶部内高光 |
| `--color-accent-text` / `-hover` | `#3dd6e6` / `#6fe3ee` | 链接、选中图标 |
| `--color-accent-solid` / `-hover` | `#3dd6e6` / `#5ce0ec` | 主按钮、开关（配墨色字） |
| `--color-accent-tint` | `rgb(61 214 230 / .12)` | 强调浅底、徽章 |
| `--color-success` / `-tint` | `#57d67f` / 12% | 运行中、健康 |
| `--color-warning` / `-tint` | `#f2b544` / 12% | 偏差、待批准 |
| `--color-danger` / `-tint` | `#ff6b6e` / 12% | 失败、删除 |
| `--color-info` / `-tint` | `#7ab0ff` / 12% | 提示、通知 |
| `--color-focus` | `#7ce8f2` | 焦点色 |
| `--focus-ring` | `0 0 0 2px bg-page, 0 0 0 4px focus` | 键盘焦点双环（Geist 写法） |
| `--shadow-sm` / `-md` / `-lg` | 见 tokens.css | 深色下阴影浓（40%–55% 黑），并带 1px 透明白轮廓 |
| `--shadow-inset-highlight` | `inset 0 1px 0 0 highlight` | 卡片、浮层顶部内高光 |
| `--material-glass-bg` | `rgb(22 23 27 / .72)` | 玻璃浮层底 |
| `--material-glass-blur` | `16px` | 玻璃模糊 |
| `--material-glow-color` | `rgb(61 214 230 / .16)` | 主光晕（航迹青） |
| `--material-glow-secondary` | `rgb(255 201 168 / .06)` | 副光晕（破晓杏） |
| `--material-noise-opacity` / `-blend` | `.025` / `overlay` | 噪点 |

### 4.3 尺度（所有主题共用）

| 类别 | 变量与值 |
| --- | --- |
| 间距（4px 基数） | `--space-1..16`：4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64px |
| 圆角 | `--radius-xs` 4、`-sm` 6（按钮、输入框）、`-md` 8、`-lg` 12（卡片、浮层）、`-xl` 16、`-full` |
| 字体 | `--font-display`：Sora（标题、字标）；`--font-sans`：IBM Plex Sans + Noto Sans SC；`--font-mono`：JetBrains Mono。均为 SIL OFL 许可，见 brand.md |
| 字号 | 12 / 13 / 14（正文）/ 16 / 20 / 24 / 32px |
| 字重 | 400 / 500 / 600 |
| 字距 | 正文 `-0.006em`，大标题 `-0.02em`，字标 `0.01em` |
| 动效时长 | `--motion-duration-instant` 80ms、`-fast` 120ms、`-normal` 200ms、`-slow` 320ms |
| 缓动 | `--motion-ease-out` `cubic-bezier(.23,1,.32,1)`（与 Linear 的 ease-out-quint 相同【来源】）、`-in-out`、`-spring`（轻微回弹） |
| 模糊 | `--blur-sm` 8、`-md` 16、`-lg` 24px，`--blur-saturate` 1.6 |
| 层级 | `--z-sticky` 10、`--z-overlay` 100、`--z-toast` 200 |
| 布局 | 见第 7 节 |

### 4.4 组件变量（示例）

| 变量 | 指向 | 说明 |
| --- | --- | --- |
| `--button-primary-bg` / `-hover` / `-fg` | accent-solid / accent-solid-hover / text-on-accent | 主按钮 |
| `--button-secondary-bg` / `-hover` / `-border` | bg-raised / bg-overlay / border-default | 次按钮 |
| `--button-radius` / `--button-height` | radius-sm / 32px | |
| `--input-bg` / `-border` / `-border-hover` | bg-surface / border-default / border-strong | 输入框 |
| `--card-bg` / `-border` / `-radius` / `-shadow` | bg-surface / border-subtle / radius-lg / inset-highlight | 卡片 |
| `--panel-bg` / `--panel-divider` | bg-surface / border-subtle | 分区面板 |
| `--overlay-bg` / `-border` / `-radius` / `-shadow` | bg-overlay / border-default / radius-lg / shadow-lg + 内高光 | 浮层 |
| `--sidebar-bg` / `-item-bg-hover` / `-item-bg-active` | bg-page / bg-hover / bg-active | 侧栏 |

### 4.5 动效与减少动效

- 微交互（悬停、按下）用 `fast`；面板、浮层出现用 `normal` + `ease-out`；只动 `opacity` 和 `transform`，不动布局属性。
- `prefers-reduced-motion: reduce` 时，所有时长变量置 0、回弹缓动改为 linear。组件只要用变量写过渡，就自动遵守，无需单独判断。

## 5. 三套内置主题的差异

切换方式：`<html data-theme="dark | light | glass">`，默认 `dark`。三套主题**只改变量值**，组件代码完全相同。

| 维度 | 深色 `dark`（默认、主推） | 浅色 `light` | 玻璃 `glass`（高端） |
| --- | --- | --- | --- |
| 定位 | 日常工作、信息密集，克制 | 白天、强光环境、打印截图 | 展示感、氛围感，适合概览和大屏 |
| 页面底 | `#08090b` 近黑 | `#fafafb` | `#04080b` 带一点青的黑 + 光晕 |
| 卡片 / 面板 | 实色 `#101114` | 纯白 + 细阴影 | 5% 透明白 + 24px 模糊 |
| 浮层 | 实色 `#1c1d22` | 纯白 + 大阴影 | 72% 深青灰 + 模糊 |
| 层级表达 | 背景明度 | 阴影 + 边框 | 透明度 + 模糊 + 内高光 |
| 边框 | 透明白 6% / 10% / 16% | 透明黑 6% / 10% / 16% | 透明白 8% / 12% / 20% |
| 强调色（航迹青） | 实心 `#3dd6e6` 配墨色字 / 文字 `#3dd6e6` | 加深：实心 `#0a7584` 配白字 / 文字 `#086a78` | 提亮：实心 `#5ce0ec` / 文字 `#6fe3ee` |
| 光晕 | 淡（18%），只在 hero、空状态 | 极淡（8%） | 强（28%），页面底常驻 |
| 噪点 | 2.5% overlay | 关闭 | 5% soft-light |
| 状态色 | 亮色系 | 加深到满足白底 4.5:1 | 比深色再亮一点，抵消玻璃背景变亮 |

**三套共用、不随主题变的：** 间距、圆角、字体、字号字重、动效时长与缓动、布局尺寸、层级、组件结构、焦点环的形状（双环）、状态色的色相（绿 / 黄 / 红 / 蓝）和语义、品牌色的色相（航迹青）和品牌母题。

## 6. 可访问性与对比度

标准：[WCAG 2.2 1.4.3 对比度（最低）](https://www.w3.org/TR/WCAG22/#contrast-minimum)，正文至少 4.5:1，大字（≥24px 或 ≥18.66px 粗体）至少 3:1；1.4.11 非文字对比（焦点环、控件边界）至少 3:1。禁用状态按标准不要求对比度。

下表由 `scripts/contrast.py` 按 WCAG 相对亮度公式算出，不是估计。玻璃主题的半透明表面先与底色合成再计算；"surface-on-glow"和"overlay"按叠在光晕最亮处的最坏情况计算（青色光晕 22% 叠在 `#04080b` 上约为 `#0d2a30`）。

#### dark

| 文字变量 | 色值 | page #08090b | surface #101114 | overlay #1c1d22 |
| --- | --- | --- | --- | --- |
| text-primary | #f1f2f4 | 17.78 | 16.85 | 15.02 |
| text-secondary | #a3a7b0 | 8.26 | 7.83 | 6.98 |
| text-tertiary | #868b95 | 5.82 | 5.52 | 4.92 |
| text-disabled | #4d5159 | 2.50 | 2.37 | 2.11 |
| accent-text | #3dd6e6 | 11.34 | 10.75 | 9.58 |
| success | #57d67f | 10.75 | 10.19 | 9.08 |
| warning | #f2b544 | 10.88 | 10.31 | 9.19 |
| danger | #ff6b6e | 7.19 | 6.81 | 6.07 |
| info | #7ab0ff | 8.99 | 8.52 | 7.60 |

accent-solid 按钮：#041417 on #3dd6e6 = 10.70
焦点色 #7ce8f2（非文字，要求 ≥3）：page 13.93，surface 13.20，overlay 11.76

#### light

| 文字变量 | 色值 | page #fafafb | surface #ffffff | overlay #ffffff |
| --- | --- | --- | --- | --- |
| text-primary | #16171a | 17.18 | 17.92 | 17.92 |
| text-secondary | #555a63 | 6.65 | 6.93 | 6.93 |
| text-tertiary | #6e737c | 4.57 | 4.77 | 4.77 |
| text-disabled | #a8acb3 | 2.18 | 2.28 | 2.28 |
| accent-text | #086a78 | 6.02 | 6.28 | 6.28 |
| success | #187a3c | 5.18 | 5.40 | 5.40 |
| warning | #8a5a00 | 5.68 | 5.93 | 5.93 |
| danger | #c4252c | 5.52 | 5.76 | 5.76 |
| info | #2a5fcc | 5.58 | 5.82 | 5.82 |

accent-solid 按钮：#ffffff on #0a7584 = 5.40
焦点色 #0a7584（非文字，要求 ≥3）：page 5.17，surface 5.40，overlay 5.40

#### glass

| 文字变量 | 色值 | page #04080b | surface #111417 | surface-on-glow #19353a | overlay #203b41 |
| --- | --- | --- | --- | --- | --- |
| text-primary | #f4f5f8 | 18.44 | 16.95 | 11.95 | 10.92 |
| text-secondary | #bcc2d0 | 11.26 | 10.35 | 7.30 | 6.67 |
| text-tertiary | #a2a9ba | 8.54 | 7.85 | 5.53 | 5.06 |
| text-disabled | #555b6b | 2.96 | 2.72 | 1.92 | 1.76 |
| accent-text | #6fe3ee | 13.30 | 12.23 | 8.62 | 7.88 |
| success | #62e08a | 12.01 | 11.04 | 7.79 | 7.12 |
| warning | #f5bd55 | 11.77 | 10.82 | 7.63 | 6.97 |
| danger | #ff8789 | 8.69 | 7.99 | 5.63 | 5.15 |
| info | #8bbcff | 10.28 | 9.45 | 6.66 | 6.09 |

accent-solid 按钮：#041417 on #5ce0ec = 11.93
焦点色 #9ef0f6（非文字，要求 ≥3）：page 15.55，surface 14.30，surface-on-glow 10.08，overlay 9.21

结论：

- 三套主题的主、次、三级文字和所有状态色，在所有背景层上都 ≥4.5:1。最低值是深色三级文字在浮层上 4.92:1、玻璃三级文字在浮层上 5.06:1。
- 调整记录：深色三级文字最初 `#7d828c` 在浮层上只有 4.36:1，提亮到 `#868b95`。玻璃主题换成青色光晕后，光晕处背景变亮，三级文字和危险色分别不足（4.02、4.27），已把三级文字提亮到 `#a2a9ba`、危险色提亮到 `#ff8789`、光晕强度从 26% 降到 22%，次文字同步提到 `#bcc2d0` 保持层级差。
- 禁用文字刻意低于 3:1，只用于禁用状态，不得用于任何需要阅读的信息。
- 实心强调按钮：深色墨字 on 航迹青 10.70、浅色白字 on 深青 5.40、玻璃墨字 on 亮青 11.93，均满足 4.5:1。
- 焦点色（非文字，要求 ≥3:1）在三套主题所有背景上都 ≥5.17，见上表；双环内圈用页面底色隔开，在任何表面上都清晰。
- 改动任何文字或背景变量后，必须重跑 `python3 scripts/contrast.py` 并更新本节表格。

## 7. 布局原则

目标：不做整页从上往下滚的"瀑布流"长页面。默认用**撑满视口的应用外壳**：外壳尺寸固定，内部划分区域，滚动只发生在区域内部。不是硬性规定，文档类、设置向导这类本来就是线性阅读的页面可以整页滚动。

**1. 视口高度外壳**

- 外壳 `height: 100dvh`（回退 `100vh`），`overflow: hidden`；页面本身（`html`、`body`）不滚动。
- 顶栏高度固定 `--layout-header-height`（48px），其余高度给内容区。

**2. 用 CSS Grid 划分区域**

- 典型三栏：侧栏 / 列表 / 详情。

```css
.app-shell {
  display: grid;
  grid-template-rows: var(--layout-header-height) minmax(0, 1fr);
  grid-template-columns: var(--layout-sidebar-width) var(--layout-list-width) minmax(var(--layout-detail-min-width), 1fr);
  grid-template-areas:
    "header header header"
    "sidebar list detail";
  height: 100dvh;
  overflow: hidden;
  gap: var(--layout-panel-gap);
  background: var(--panel-divider); /* 1px 间隙即分割线，每条线只画一次 */
}
```

- 用 1px `gap` 透出底色做分割线，而不是每个面板各画边框，避免两条边框叠成 2px（Geist "每条边框只画一次"的原则）。
- 列表 / 详情之间可拖动调宽，宽度存进本地设置，拖动范围受最小宽度约束。

**3. 区域内滚动**

- 每个区域是 `min-height: 0; overflow: auto;` 的滚动容器。**`minmax(0, 1fr)` 和 `min-height: 0` 必不可少**，否则 grid / flex 子项会被内容撑开，滚动跑到整页上。
- 区域自己的标题栏、工具栏用 `position: sticky; top: 0` 固定在区域顶部。
- 加 `overscroll-behavior: contain`，内层滚到底不带动外层；加 `scrollbar-gutter: stable`，滚动条出现时内容不跳动。
- 长列表在区域内用虚拟列表，只渲染可见行。

**4. 组件外框固定，内部分区**

- 卡片、面板这类组件给定外框尺寸（或由 grid 轨道决定），内部再分"头 / 内容 / 底"三段，只有内容段滚动。
- 对话框同理：最大高度 `min(640px, 85dvh)`，头和底部按钮固定，中间滚动。

**5. 最小尺寸**

- 列表最小 `--layout-list-min-width`（280px），详情最小 `--layout-detail-min-width`（420px）。空间不够时不压缩到不可用，而是按下面的规则折叠。

**6. 窄屏折叠**

- ≤960px（`--layout-breakpoint-compact`）：侧栏收成图标栏 `--layout-sidebar-width-collapsed`（56px），列表 + 详情仍并排。
- ≤640px（`--layout-breakpoint-narrow`）：改成单栏，列表和详情二选一显示，详情带返回按钮；侧栏变成抽屉。
- CSS 媒体查询不能读取 CSS 变量，断点变量只作为文档和 JS 里 `matchMedia` 的单一来源；CSS 里直接写同样的数值，并由测试检查两边一致。

**布局变量（已写入 tokens.css）：**

| 变量 | 值 | 用途 |
| --- | --- | --- |
| `--layout-header-height` | 48px | 顶栏高度 |
| `--layout-sidebar-width` | 240px | 侧栏宽 |
| `--layout-sidebar-width-collapsed` | 56px | 侧栏收起宽 |
| `--layout-list-width` | 360px | 列表默认宽 |
| `--layout-list-min-width` | 280px | 列表最小宽 |
| `--layout-detail-min-width` | 420px | 详情最小宽 |
| `--layout-panel-gap` | 1px | 区域间分割线 |
| `--layout-breakpoint-compact` | 960px | 侧栏收起断点 |
| `--layout-breakpoint-narrow` | 640px | 单栏断点 |

## 8. 后续工作

- 在 `src/components/` 里按本文变量实现基础组件（按钮、输入框、卡片、面板、浮层、外壳），组件只读语义变量和组件变量。
- 增加主题切换（写 `data-theme`，存本地设置，首次跟随系统 `prefers-color-scheme`，但默认深色）。
- 接入 Radix + Tailwind 时，Tailwind 的主题配置只引用这些 CSS 变量，不另写色值。
- 加一个检查：组件样式里不允许出现字面量颜色，只能用变量。
