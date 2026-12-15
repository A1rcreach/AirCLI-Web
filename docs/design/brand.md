# AirCreach 品牌识别

品牌与产品：**AirCreach**；命令行工具：`airctl`（只作命令名出现）；站点：`aircreach.duckdns.org`。本文定义网页前端的品牌识别，主题变量见 [dark-theme.md](dark-theme.md)，代码见 `src/styles/tokens.css` 中的 `--brand-*` 和 `src/assets/brand/`。

**现状：** 目前没有任何既有的标志或品牌色，以下全部从零设计，均为【自定】。后端仓库里只有通知页用的几处通用色（`#1d2330`、`#0b6bcb` 等），没有品牌含义，不沿用。

## 1. 品牌概念：从名字出发

名字拆成 **air** 和 **reach** 两半：

- **air（空气、高空）：** 轻、通透、安静。界面不堆东西，大面积留暗，层级靠明度和透明度，而不是靠粗边框和重阴影。
- **reach（抵达、触及）：** 从这里伸向远处，连到每一台服务器、每一个服务。管理平台的本质就是"够得着、管得到"。

合起来的意象是**航迹**：飞机在高空划过留下的一道细长、发光、渐渐消散的尾迹，它的一端是出发点，另一端抵达一个节点。航迹同时表达"轻"（在空中）、"远"（延伸）、"连接"（两点之间）。

一句话：**一道光，从暗处出发，稳稳地抵达。**

品牌气质三个词：**通透、精准、从容**。不炫技，不卡通，不霓虹。

## 2. 品牌色

### 2.1 主色：航迹青 Contrail Cyan `#3dd6e6`

- 高空晴天的青、航迹被阳光照亮时的冷光。
- 为什么是它：三家参考产品的识别色分别是靛蓝（Linear）、蓝（Vercel）、红（Raycast），青色与三者都拉得开；青色在近黑底上明度高、看得清，饱和度控制在不刺眼的范围；色相也和"空气"直接相关。

| 变量 | 色值 | 用途 |
| --- | --- | --- |
| `--brand-contrail` | `#3dd6e6` | 品牌主色；暗色主题的实心强调和强调文字 |
| `--brand-contrail-bright` | `#6fe3ee` | 暗底上的悬停、玻璃主题的强调文字 |
| `--brand-contrail-deep` | `#0a7584` | 浅色主题的实心强调（配白字） |
| `--brand-ink` | `#041417` | 航迹青实心上的文字（墨色，带一点青） |

### 2.2 辅色：云雾 `#a8f0e8` 与破晓杏 `#ffc9a8`

- **云雾**是航迹青和白之间的过渡色，用于渐变中段和标志高光。
- **破晓杏**是高空日出时云边的暖光，只用于**装饰**（渐变终点、副光晕、标志节点外环），**绝不承载状态含义**，避免和警告黄混淆。一冷一暖，是本品牌和三家纯冷色调的根本区别。

### 2.3 对比度（重新计算，WCAG 2.2）

完整表格见 dark-theme.md 第 6 节，由 `scripts/contrast.py` 计算：

| 用法 | 前景 / 背景 | 对比度 |
| --- | --- | --- |
| 暗色：强调文字 on 页面底 | `#3dd6e6` / `#08090b` | 11.34 |
| 暗色：强调文字 on 浮层 | `#3dd6e6` / `#1c1d22` | 9.58 |
| 暗色：主按钮墨字 | `#041417` / `#3dd6e6` | 10.70 |
| 浅色：强调文字 on 白 | `#086a78` / `#ffffff` | 6.28 |
| 浅色：主按钮白字 | `#ffffff` / `#0a7584` | 5.40 |
| 玻璃：强调文字 on 光晕处浮层 | `#6fe3ee` / 约 `#203b41` | 7.88 |
| 玻璃：主按钮墨字 | `#041417` / `#5ce0ec` | 11.93 |

注意：航迹青在白底上只有 1.76，**浅色主题绝不能把 `#3dd6e6` 当文字或按钮底**，必须用深青。

### 2.4 状态色随之调整

航迹青占了青色，状态色避开青色：成功用偏黄绿的 `#57d67f`，信息用偏蓝的 `#7ab0ff`（浅色主题 `#187a3c`、`#2a5fcc`）。四个状态色和品牌色之间色相至少相隔约 30°。

## 3. 品牌渐变与光晕

- **品牌渐变** `--brand-gradient`：`100deg`，航迹青 → 云雾 → 破晓杏，在 oklab 中插值，避免中段发灰。用于：字标中的强调细节、登录页标题下的细线、引导页大标题的文字渐变（`background-clip: text`）。**一屏最多出现一次。**
- **航迹线** `--brand-trail`：从透明渐亮到航迹青，末端一点白。宽 `--brand-trail-width` 1.5px，像一道发光的细线。
- **光晕签名：** 主光晕是航迹青（暗色 16%、玻璃 22%、浅色 10%），副光晕是破晓杏（6% / 12% / 10%），两者放在对角。"冷主光 + 暖副光"的组合就是 AirCreach 的氛围签名，三家参考都是单色冷光。

## 4. 标志与字标

已定稿：方向三「Prism A」精修版（用户 2026-12-13 确认，不再审阅）。源文件在 /workspace/logo-redesign/：`src/prism.js` 用同一组参数化 SVG 生成图标、字标、变形和动画，`final/` 是导出的 svg、png、视频与 README。

- 四件套：静态图标、常驻动态循环（持续、细微的动效）、字标（全小写 aircreach，Sora 转路径）、图标与字标双向变形。另有 compact（32–64px）与 small（16px）简化档、浅色版、app 图标底板、减少动效版。
- 配色从航迹青到破晓杏（#3dd6e6 → #ffc9a8），浅底用深青 #0a7584 承担轮廓。
- 用法：减少动效时用静态版；16px 用 small 档；不加阴影、不描边、不变形。
- 实现位置：`src/brand/engine/`（brand.js、prism.js 从 logo-redesign/src 移入，只改成 ES 模块入口，并把量 i 点的 DOM getBBox 换成按路径坐标求包围盒；glyphs.json 只留 Sora 400）、`src/brand/BrandMark.tsx`（图标或字标，约每秒 20 帧、6 秒一个循环的常驻动效：棱面光流动，96px 以上加沿光束移动的光点；ui.motion 为 reduce 或系统偏好减少动效时渲染静态版；≤ 24px 用 small 档、≤ 64px 用 compact 档）。侧栏用图标 + 字标，设计样张用 128px 图标与大字标；`src/assets/brand/` 放导出的静态 svg（图标、字标深浅版、small 档、favicon）。旧的航迹标 mark.svg、wordmark.svg 已删除。
- 大小写：品牌名统一写作 "AirCreach"，字标可用小写 aircreach。

## 5. 字体（全部内置，不依赖系统字体）

所有字体都是随产物打包、嵌进 Go 二进制的内置资产：不走 CDN，也不用 `local()` 去找系统字体（各平台系统字体的渲染质量和字形覆盖不一致，有的明显发虚）。六套字体全部是 SIL OFL 1.1，许可允许随软件打包、嵌入、再分发和商用，只是不能单独售卖字体；OFL 要求随字体附带许可，产物里放 `licenses/`，“关于”页列出每套字体与版权行。

### 5.1 选定的字体

| 字体 | 来源（版本） | 许可（已打开核实） | 文件与体积（woff2，实测） | 用在哪里 |
| --- | --- | --- | --- | --- |
| IBM Plex Sans Variable | `@fontsource-variable/ibm-plex-sans` 5.3.1，可变字重 100–700 | OFL 1.1，保留字体名 “Plex”：[IBM/plex LICENSE](https://raw.githubusercontent.com/IBM/plex/master/LICENSE.txt) | latin 45.7 KB + latin-ext 31.0 KB，一个文件包含全部字重 | 界面外框（侧栏、顶栏的文字）、正文、表单、按钮、数据表格；数字本身等宽（10 个数字都是 600 单位） |
| Sora Variable | `@fontsource-variable/sora`，可变字重 100–800 | OFL 1.1：[google/fonts sora OFL.txt](https://raw.githubusercontent.com/google/fonts/main/ofl/sora/OFL.txt) | latin 33.6 KB + latin-ext 15.5 KB | 标题与展示、字标、指标大数字（数字默认是比例宽，大数字打开 `tnum`） |
| JetBrains Mono Variable | `@fontsource-variable/jetbrains-mono`，可变字重 100–800 | OFL 1.1：[JetBrains/JetBrainsMono OFL.txt](https://raw.githubusercontent.com/JetBrains/JetBrainsMono/master/OFL.txt) | latin 40.4 KB + latin-ext 15.2 KB | 代码、命令、日志、unit 名、路径、哈希、ID；状态栏 |
| Noto Sans SC Variable（与思源黑体同源） | `@fontsource-variable/noto-sans-sc` 5.3.2，可变字重 100–900 | OFL 1.1，保留字体名 “Source”：[notofonts/noto-cjk LICENSE](https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/LICENSE)、[google/fonts notosanssc OFL.txt](https://raw.githubusercontent.com/google/fonts/main/ofl/notosanssc/OFL.txt) | 按 unicode-range 切成 101 片，合计 4.50 MB，单片 2–76 KB；覆盖 13,635 个码位，其中汉字 12,242 个 | 所有中文：界面外框、正文、表格、中文标题（600 / 700） |
| Noto Sans SC 生僻字分片（自建） | 同一字体的 Google Fonts 源文件 `NotoSansSC[wght].ttf`，用 fontTools 取上一行没覆盖的码位 | 同上（OFL 1.1；子集是修改版，字体内部名称不用保留名 “Source”） | 16,936 个码位，整体 4.68 MB（实测），构建时切成约 40 片，每片约 120 KB | 人名、路径、日志里偶尔出现的生僻字；页面上没有这些字时一个字节也不下载 |
| 得意黑 Smiley Sans | `@fontsource/smiley-sans` 5.2.2 | OFL 1.1，保留字体名 “得意黑”：[atelier-anchor/smiley-sans LICENSE](https://raw.githubusercontent.com/atelier-anchor/smiley-sans/main/LICENSE) | 单文件 1.15 MB，8,057 个汉字，只有一种斜体字重 | 只用于品牌展示：登录页标语、空状态大标题、样张品牌区；不进外框、表格和正文 |

- 二进制里字体合计约 10.5 MB（拉丁 0.18 + 中文常用 4.50 + 生僻 4.68 + 得意黑 1.15）。浏览器只下载用到的分片：现在的中文界面文案共 274 个不同汉字，落在 11 片里，合计 627 KB（实测）；加上三套拉丁字体的 latin 分片约 120 KB。
- 这几套字体的角色分工：Plex 有工程气质、小字号清楚；Sora 几何、字形宽松，契合“轻、通透”；Noto Sans SC 中性、笔画干净，和 Plex 的字重刻度能对齐；得意黑是窄长斜体，有个性，只放在大字号的品牌位置。刻意不用 Inter 和 Geist：前者是 Linear 一类产品的标配，后者是 Vercel 自家字体，用了就会“像它们”。

### 5.2 评估过但不选的

| 字体 | 结论 | 依据 |
| --- | --- | --- |
| HarmonyOS Sans SC | 不选 | [许可](https://raw.githubusercontent.com/openharmony/global_system_resources/master/LICENSE_Fonts)允许免费随软件嵌入和分发，但只限“unmodified copies”，并明确“may not make any modifications”。子集化、切片、转 woff2 都算修改；不切片就要整套打包，每个字重都是几 MB。许可还写明可撤销。 |
| MiSans | 不选 | [许可协议](https://hyperos.mi.com/font-download/MiSans%E5%AD%97%E4%BD%93%E7%9F%A5%E8%AF%86%E4%BA%A7%E6%9D%83%E8%AE%B8%E5%8F%AF%E5%8D%8F%E8%AE%AE.pdf)和 [FAQ](https://hyperos.mi.com/font/faq) 都说可以免费商用、可以嵌入，但要在软件里注明使用了 MiSans；同时“不得单独将 MiSans 字体或其组件……分发”，也“不得……进行外观上的更改”。把分片当网页字体发给浏览器算不算单独分发组件，协议没写清。 |
| 阿里巴巴普惠体、OPPO Sans | 不选 | 本轮没能打开官方许可页：alibabafonts.com 要 JavaScript 渲染才能看，OPPO 开放平台页面超时。许可没核实，就不打包。 |
| 苹方、微软雅黑 | 不选 | 都是操作系统自带的字体，许可随系统授予，不能随我们的二进制分发（没有另查链接）。思源黑体 / Noto Sans SC 就是它们的开源替代。 |
| 霞鹜文楷 | 不选 | [OFL 1.1](https://raw.githubusercontent.com/lxgw/LxgwWenKai/main/OFL.txt)，附加条款允许只为网页转成 woff2 后继续用保留名。但楷体的人文气质不适合信息密集的运维界面。以后做长篇说明文档时可以再考虑。 |
| IBM Plex Sans SC | 记为替代方案 | OFL 1.1，和 Plex 拉丁同一家族，搭配最和谐，覆盖 20,971 个汉字。但 Fontsource 只提供不切片的静态文件，每个字重 3.81–4.02 MB（实测），四个字重 15.7 MB，要自己切片。见 decisions.md 第 4 条。 |
| 更纱黑体 Sarasa Gothic | 不选 | 中文按两个英文宽度对齐的等宽字体，体积很大。代码里的中文退到 Noto Sans SC，不追求严格的 2:1 对齐。 |

### 5.3 回退链与度量对齐

每条字体栈都是“拉丁字体 → 同一份 Noto Sans SC 分片（带度量覆盖）→ 生僻字分片 → 通用族名”。中文分片按三种角色各注册一个别名族，用的是同一批文件，浏览器只缓存一份：

```css
--font-sans:    "IBM Plex Sans Variable", "AC CJK Text", sans-serif;
--font-display: "Sora Variable", "AC CJK Display", sans-serif;
--font-mono:    "JetBrains Mono Variable", "AC CJK Mono", monospace;
--font-brand:   "Sora Variable", "Smiley Sans", "AC CJK Display", sans-serif;
```

| 别名族 | 文件 | ascent / descent / line-gap 覆盖 | size-adjust | 对齐的目标 |
| --- | --- | --- | --- | --- |
| AC CJK Text | Noto 常用 101 片 + 生僻约 40 片 | 102.5% / 27.5% / 0% | 100% | IBM Plex Sans（hhea 1.025 / 0.275） |
| AC CJK Display | 同上 | 97% / 29% / 0% | 100% | Sora（0.97 / 0.29） |
| AC CJK Mono | 同上 | 102% / 30% / 0% | 100% | JetBrains Mono（1.02 / 0.30） |
| Smiley Sans | 得意黑单文件 | 97% / 29% / 0% | 100% | Sora |

- 为什么要覆盖：Noto Sans SC 的 hhea 是 1.16 / 0.288，比 Plex 高出约 0.15em。中英混排时同一行里有两套纵向度量，行盒会被撑高，基线也会跳。覆盖成与拉丁字体相同的值以后，混排行高稳定，汉字字面（中心约在 0.38em）也正好落在拉丁大写字母的中线附近。以上数值都用 fontTools 从实际的 woff2 文件里读出来。
- size-adjust 保持 100%：中文是主要阅读文字，不为了迁就拉丁字母的 x 高度把汉字缩小。
- 缺字不破版：中文两层分片合起来覆盖 Noto Sans SC 的全部 30,890 个码位。只有字体里本来就没有的字符（emoji、扩展 B 区以后的汉字）才会落到最后的通用族名。这是唯一会用到系统字体的情况，字形宽度不同，但行高仍由行高 token 固定，不会破版。
- 代码里的中文落到 AC CJK Mono，宽 1em，而英文字符宽 0.6em。不追求两个英文宽度对一个汉字的对齐，表格类数据也不靠空格对齐。

### 5.4 子集化与加载

实现位置：`scripts/gen-fonts.mjs` 从 Fontsource 包生成 `src/styles/fonts.css`（拉丁三套可变字体、中文三个别名族、得意黑，全部 `font-display: block`、只用 woff2、不写 `local()`），`src/app/fonts.ts` 引入；`src/styles/fonts.test.ts` 检查字体栈与 @font-face。生僻字分片与拉丁分片预加载还没实现（第一阶段剩余项），在此之前生僻字落到通用族名。

- 子集化：拉丁字体只打 latin 和 latin-ext 两个分片。中文常用部分直接用 Fontsource 按 Google Fonts 切好的 101 片。生僻部分由构建脚本从固定版本的源文件生成：源文件的 sha256 写进仓库，用 fontTools 取剩下的码位、保留全部 OpenType 特性、按码位顺序切成约 120 KB 一片，同时生成 @font-face 规则。三个别名族的 CSS 也由同一个脚本生成，不手写。
- unicode-range：每个分片都声明自己的 unicode-range，浏览器只请求页面上真的出现了的字符所在的分片。
- font-display：全部用 `block`。字体和页面同源，从二进制里直接出，又是长缓存，几乎没有等待；用 `block` 可以避免先闪一下系统字体再替换。
- 预加载：三套拉丁字体的 latin 分片在 index.html 里 `<link rel="preload" as="font" type="font/woff2" crossorigin>`，构建时注入带哈希的地址；中文分片不预加载，由 unicode-range 按需请求；得意黑只在用到 `--font-brand` 的页面请求。
- 缓存：`/assets/*` 文件名带内容哈希，控制服务返回 `Cache-Control: public, max-age=31536000, immutable`。
- 检查：单元测试检查 tokens.css 的字体栈里没有系统字体名，也没有 `local(`；截图脚本在截图前等 `document.fonts.ready`，并断言各字体族都是 loaded 状态。

## 6. 品牌母题与出现位置

| 母题 | 形态 | 出现位置 | 不出现在 |
| --- | --- | --- | --- |
| **航迹线** | 1.5px 发光细线，沿曲线从透明渐亮，末端一个节点 | 登录页（从左下划向登录框）、概览页 hero（横穿顶部）、加载（沿路径描线） | 表格、表单、日志 |
| **节点** | 白点 + 杏色细环，6px | 航迹终点、服务拓扑中的服务器节点、字标 `i` 的点、"已连接"状态 | 普通列表项 |
| **等高线** | 极淡的同心弧线（间距 28px，不透明度 6%），像高空俯瞰的地形 | 登录页背景、空状态背景、概览 hero 背景 | 信息密集区；**不用方格网格**（那是 Vercel 一类站点的常见做法） |
| **冷暖双光** | 航迹青主光晕 + 破晓杏副光晕，位于对角 | 概览 hero、登录页、浮层后方 | 浅色主题中弱化到 10% |

**动效：**

- 加载：一道航迹沿曲线描出（`stroke-dashoffset`，`--motion-duration-trail` 1400ms），到达终点时节点亮起，循环。替代通用的转圈。
- 连接成功（如主机代理连上、操作完成）：节点外环一次性扩散淡出，200ms。
- `prefers-reduced-motion: reduce` 时，航迹直接完整显示、不描线，时长变量为 0。

## 7. 与三家参考产品的区别

| 维度 | Linear | Vercel | Raycast | **AirCreach** |
| --- | --- | --- | --- | --- |
| 识别色 | 靛蓝 | 黑白 + 蓝 | 红 | **航迹青 + 破晓杏（冷暖双色）** |
| 主按钮 | 靛蓝底白字 | 黑白反色 | 半透明白底黑字 | **青底墨字** |
| 背景母题 | 光束、渐变 | 方格网格 | 渐变、键帽 | **等高线 + 航迹线** |
| 标志语言 | 几何 | 三角 | 几何 | **曲线航迹 + 节点** |
| 字体 | Inter 系 | Geist | Inter 系 | **Sora + IBM Plex Sans** |
| 加载 | 常规 | 常规 | 常规 | **航迹描线** |

表中三家的"背景母题、标志语言、加载"是对其官网的印象概括，不是官方定义。参考它们的只有"做法"：近黑分层、低透明度细边框、克制的动效、变量驱动主题；颜色、标志、字体、母题都是 AirCreach 自己的。

## 8. 变量清单（已写入 tokens.css）

| 变量 | 值 | 用途 |
| --- | --- | --- |
| `--brand-contrail` | `#3dd6e6` | 品牌主色 |
| `--brand-contrail-bright` | `#6fe3ee` | 暗底亮色 |
| `--brand-contrail-deep` | `#0a7584` | 浅底深色 |
| `--brand-mist` | `#a8f0e8` | 渐变中段 |
| `--brand-dawn` | `#ffc9a8` | 暖色装饰 |
| `--brand-ink` | `#041417` | 青底上的文字 |
| `--brand-gradient` | 青 → 雾 → 杏，100deg，oklab | 品牌渐变 |
| `--brand-trail` | 透明 → 青 → 白，90deg | 航迹线 |
| `--brand-trail-width` | 1.5px | 航迹线宽 |
| `--brand-trail-color` | 航迹青（浅色主题 `#19acba`） | SVG 里描的航迹（登录页） |
| `--brand-gradient-text` | 品牌渐变（浅色主题换成深青 → 深杏） | 渐变文字 `text-brand-gradient`，保证白底对比度 |
| `--brand-node-size` | 6px | 节点直径 |
| `--brand-contour-gap` | 28px | 等高线间距 |
| `--brand-contour-opacity` | 0.06 | 等高线不透明度 |
| `--motion-duration-trail` | 1400ms | 航迹描线时长 |
| `--font-display` | Sora Variable → AC CJK Display | 标题与展示 |
| `--font-brand` | Sora Variable → 得意黑 → AC CJK Display | 品牌展示（登录页标语、空状态大标题） |
