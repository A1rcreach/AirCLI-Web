# 设计 token

实现位置：`src/styles/tokens.css`（变量本体）、`src/styles/theme.css`（Tailwind 映射与字体角色）、`src/styles/materials.css`（材质工具类）。
调研依据和对比度计算见 [dark-theme.md](dark-theme.md)，品牌色来源见 [brand.md](brand.md)。改任何文字或背景色后必须重跑 `python3 scripts/contrast.py`。

## 1. 分层

1. **色阶**（`--palette-*`，`:root`）：由航迹三色推导的完整色阶，只给主题块和装饰使用。
2. **原始值**（`--raw-*`，主题块内）：主题内部使用的基础色。
3. **语义变量**（`--color-*`、`--shadow-*`、`--material-*`）：表达用途，组件只读这一层。
4. **组件变量**（`--button-*`、`--card-*`、`--sidebar-*` …）：需要单独调的组件才有，默认指向语义变量。
5. **Tailwind 映射**：`theme.css` 用 `@theme inline` 把语义变量接成工具类（`bg-surface`、`text-fg-secondary`、`border-line`、`text-state-danger` …），并清空 Tailwind 默认调色板，组件里写不出 `bg-blue-500` 这类字面颜色。

Tailwind 与本项目同名的命名空间（`--radius-*`、`--font-*`、`--font-weight-*`、`--blur-*`、`--breakpoint-*`）直接写在 `tokens.css` 的 `@theme static` 里，既生成工具类，又原样输出同名 CSS 变量。名字不同的（颜色、字号、字距、阴影、缓动）在 `theme.css` 里映射，映射名刻意与源变量不同，避免循环引用。

## 2. 色板

### 2.1 航迹三色扩展的色阶

在 OKLCH 中推导：色相固定为品牌色色相，明度按 0.975 → 0.22 等距下降，色度在两端收窄，锚点强制等于品牌原值。

| 色阶 | 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| contrail（航迹青） | #e5fcff | #c9f9ff | #96effa | #6fe3ee | **#3dd6e6** | #19acba | #0b8792 | **#0a7584** | #065259 | #04373d | #011f23 |
| dawn（暖桃） | #fff4ee | #ffeadd | **#ffc9a8** | #f7b78f | #fba771 | #d08351 | #a66539 | #88512b | #673b1e | #482710 | #2c1303 |

中性灰（偏冷，色相约 265°）：`--palette-neutral-0 #08090b` … `-75 #1c1d22`（深色四层背景）、`-300 #4d5159`、`-500 #868b95`、`-600 #a3a7b0`、`-900 #f1f2f4`、`-950 #fafafb`，完整 14 级见 tokens.css。

### 2.2 语义色

| 语义 | 深色 | 浅色 | 用途 |
| --- | --- | --- | --- |
| bg-page / surface / raised / overlay | #08090b / #101114 / #16171b / #1c1d22 | #fafafb / #fff / #fff / #fff | 页面、卡片、抬升控件、浮层 |
| bg-inset | #050607 | #f1f2f4 | 代码块、日志等内嵌区 |
| text-primary / secondary / tertiary / disabled | #f1f2f4 / #a3a7b0 / #868b95 / #4d5159 | #16171a / #555a63 / #6e737c / #a8acb3 | 文字四级 |
| accent-solid / accent-text | #3dd6e6（墨字）/ #3dd6e6 | #0a7584（白字）/ #086a78 | 主按钮、链接、选中 |
| accent-glow | 青 35% | 深青 25% | 主按钮悬停光晕、开关、实时节点 |
| success / warning / danger / info | #57d67f / #f2b544 / #ff6b6e / #7ab0ff | #187a3c / #8a5a00 / #c4252c / #2a5fcc | 状态（总配文字，不只靠颜色） |
| danger-solid + text-on-danger | #ff6b6e + #1d0506 | #c4252c + #fff | 危险按钮、按住确认 |
| decor-warm | #ffc9a8 | #f7b78f | 只做装饰（渐变终点、副光晕），**不承载状态** |
| focus | #7ce8f2 | #0a7584 | 焦点双环 |

对比度：所有文字与状态色在所有背景层 ≥ 4.5:1，详表见 dark-theme.md 第 6 节。本轮新增的 danger-solid 组合：深色 #1d0506 on #ff6b6e = 7.04（玻璃 on #ff8789 = 8.43），浅色白字 on #c4252c = 5.76。

## 3. 主题

- `<html data-theme="dark | light | glass">`，默认 **dark**；用户选择存 `localStorage["aircreach.theme"]`。
- 三套主题只改变量值，组件代码完全相同。浅色是可选主题；玻璃是展示向主题，保留但不主推（见待确认）。
- 不支持 backdrop-filter 时玻璃退化为高不透明度实色（tokens.css 末尾）。

## 4. 字体层级

字体全部是内置资产（选型、许可、体积、回退链和加载策略见 [brand.md](brand.md) 第 5 节），字体栈里不出现任何系统字体名：

| 变量 | 字体栈 | 用在哪里 |
| --- | --- | --- |
| `--font-sans` | IBM Plex Sans Variable → AC CJK Text → sans-serif | 界面外框（侧栏、顶栏的文字）、中文正文、表单、按钮、数据表格 |
| `--font-display` | Sora Variable → AC CJK Display → sans-serif | 页面标题、卡片标题、指标大数字、字标 |
| `--font-mono` | JetBrains Mono Variable → AC CJK Mono → monospace | 代码、命令、日志、unit 名、路径、哈希、ID、状态栏 |
| `--font-brand` | Sora Variable → 得意黑 → AC CJK Display → sans-serif | 只用于品牌展示：登录页标语、空状态大标题、样张品牌区 |

AC CJK Text / Display / Mono 是同一批 Noto Sans SC 分片（常用 101 片 + 生僻约 40 片）注册的三个别名族，ascent / descent 分别覆盖成 Plex、Sora、JetBrains Mono 的值，中英混排时行高和基线不跳。

页面只用下面这些角色（`theme.css` 中的 `@utility type-*`），不在页面里随手拼字号字重：

| 角色 | 工具类 | 字体 / 字号 / 行高 / 字重 | 用在哪里 |
| --- | --- | --- | --- |
| Display | `type-display` | display 44 / 1.2 / 600，字距 -0.02em（中文部分字距为 0） | 总览、样张等 hero 标题 |
| Headline | `type-headline` | display 24 / 1.25 / 600 | 页面标题 |
| Title | `type-title` | display 16 / 1.35 / 600 | 卡片、面板、对话框标题 |
| Body | `type-body` | sans 14 / 1.6 / 400 | 中文正文（默认）；中文段落行高放到 1.6 |
| Label | `type-label` | sans 13 / 1.35 / 500 | 侧栏导航项、顶栏面包屑、表单标签、菜单项 |
| Caption | `type-caption` | sans 12 / 1.4 / 400，三级文字色 | 说明、时间戳 |
| Overline | `type-overline` | sans 11 / 600，大写，字距 0.06em | 侧栏分组标题 |
| Data | `type-data` | sans 13 / 1.4 / 400，`tabular-nums` | 数据表格单元格、数量与时长；Plex 的数字本身等宽，tabular-nums 保证换字体时也对齐 |
| Code | `type-code` | mono 13 / 1.5，关闭连字（`font-variant-ligatures: none`），零带内点 | unit 名、路径、哈希、命令、日志 |
| Status | `type-status` | mono 11 / 1 / 400 | 状态栏 |
| Metric | `type-metric` | display 32 / 1.1 / 600，打开 `tnum`（Sora 的数字默认是比例宽） | 指标大数字 |
| Brand | `type-brand` | brand 32–44 / 1.15 / 400 | 登录页标语、空状态大标题 |

字号刻度：11 / 12 / 13 / 14 / 16 / 20 / 24 / 32 / 44（`text-2xs` … `text-4xl`）。字重只用 400 / 500 / 600 / 700，四套可变字体都覆盖这些字重。

## 5. 间距、圆角

- 间距 4px 基数：`--space-1..16` = 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64；Tailwind `--spacing: 4px`，所以 `p-4` = 16px，两套写法一致。
- 圆角：xs 4（键帽）、sm 6（按钮、输入框）、md 8（菜单项、骨架）、lg 12（卡片、浮层）、xl 16（命令面板）、full。

## 6. 阴影与光晕

| token | 工具类 | 用途 |
| --- | --- | --- |
| `--shadow-inset-highlight` | `shadow-highlight` | 顶部 1px 内高光，卡片和按钮的“厚度” |
| `--shadow-sm` | `shadow-raised` | 开关滑块等小抬升 |
| `--shadow-md` | `shadow-floating` | 可交互卡片悬停 |
| `--shadow-lg` | `shadow-overlay` | 菜单、对话框、Toast、命令面板 |
| `--material-glow-*` | `glow-hero` / `glow-ambient` | 冷主光（青）+ 暖副光（桃）对角放置；hero 与外框底层 |
| `--color-accent-glow` | 任意值 | 主按钮悬停、激活导航指示条、实时节点的扩散 |

深色下层级主要靠背景明度，阴影只做轮廓辅助；浅色靠阴影加边框。噪点、等高线、航迹线见 materials.css 与 brand.md 第 6 节。

## 7. 层级 z-index

只允许下列值（`z-(--z-*)`）：base 0 → sticky 10 → shell 20 → drawer 90（窄屏导航抽屉、浮动详情面板）→ overlay 100（对话框、命令面板）→ popover 150（确认气泡、下拉、选择框）→ toast 200 → tooltip 300。确认气泡高于对话框，保证对话框里也能用两档确认。

## 8. 动效

| token | 值 | 用途 |
| --- | --- | --- |
| `--motion-duration-instant` | 80ms | 颜色微变 |
| `--motion-duration-fast` | 120ms | 悬停、按下、气泡出现 |
| `--motion-duration-normal` | 200ms | 面板、对话框、开关 |
| `--motion-duration-slow` | 320ms | 外框栅格变化（侧栏收起、详情面板）、Toast |
| `--motion-duration-trail` | 1400ms | 航迹描线加载 |
| `--confirm-hold-duration` | 1200ms | 按住确认时长（功能时长） |
| `--motion-ease-out` | cubic-bezier(.23,1,.32,1) | 默认 |
| `--motion-ease-in-out` | cubic-bezier(.645,.045,.355,1) | 往返（骨架流光） |
| `--motion-ease-spring` | cubic-bezier(.34,1.36,.64,1) | 轻回弹：开关滑块、导航指示条 |

规则：只动 opacity 与 transform（外框栅格列宽除外）；工具类 `duration-fast` 等统一读变量。`prefers-reduced-motion: reduce` 时所有时长变量为 0、动画只播一帧；**按住确认的时长不变**（它防误触，不是装饰），进度条保持线性。

## 9. 断点

| 名称 | 宽度 | Tailwind 变体 | 外框变化 |
| --- | --- | --- | --- |
| narrow | 640px | `narrow:` | 小于它：侧栏变抽屉，单栏 |
| compact | 960px | `compact:` | 小于它：侧栏收成 56px 图标栏 |
| inspector | 1280px | `inspector:` | 小于它：详情面板改为浮动抽屉 |
| wide | 1600px | `wide:` | 大于它：卡片网格三列 |

`@theme` 是唯一来源；`src/layout/viewport.ts` 的同名常量由测试检查与之一致。
