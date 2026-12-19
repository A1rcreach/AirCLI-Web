# 前端界面评审待办

> 状态：持续收集与讨论中，暂不改动代码，待全部评审意见收齐后统一设计并批量实施。

## 1. 侧边栏与高频导航信息架构重构

- **状态**：已完成首轮落地（本地提交在 `feat/aurora-brand-ui`，尚未推送部署）
- **已完成范围**：展开态侧边栏保留 6 域分组结构，多模块域默认展开子页面列表并支持点击域头折叠/展开（展开偏好存 `localStorage`，不写后端），管理员可在侧边栏一步直达节点、运行时、服务、主机发现、站点、证书、身份、SSO、JIT、审计、设置、系统信息；折叠态（58px）保持整洁图标与 tooltip。
- **问题**：当前将原先 14 个一级导航收拢为 6 个顶层域，进入子页面（如节点、证书、审计等）需要先点左侧域、再点顶部二级标签，两步跳转对高频切换的运维控制台来说太慢、操作路径过长。
- **拟定方向**：侧边栏常驻保留清晰的域结构，并考虑默认展开当前域的子项列表（或更直接的一步直达导航结构），让管理员在不同运维页面之间能够一步切换。
- **备注**：待后续继续讨论细节，与其他评审项汇总后再一并调整。

## 2. 声景交互反馈（Soundscape Feedback）

- **状态**：已完成首轮落地（本地提交在 `feat/aurora-brand-ui`，尚未推送部署）
- **已完成范围**：`src/primitive/soundscape/` 用纯 Web Audio API 合成 `tap` / `toggle` / `switch` / `success` / `warning` / `open` / `close` 七种极轻提示音，零音频文件、主音量很低，带全局与同提示音节流；无 AudioContext、jsdom、自动播放被拦截或合成异常时一律静默降级。开关是本机偏好，只存 `localStorage`（`aircli.soundscape.enabled`，默认关闭），不向后端写任何设置键；设置页“确认与交互”末尾提供开关与“试听”（试听不受静音限制）。全局委托监听覆盖侧栏导航、顶栏二级标签、页内标签、开关与按下态控件、主按钮、Inspector 与对话框开合、主题切换。
- **设计方向**：关键操作除了视觉反馈外，叠加克制、细腻的合成音效确认（参考 Arc 浏览器的交互声学质感），赋予按钮、切换与重要确认类似机械键盘般的触觉与听觉质感（需考虑开关与静音偏好设置）。

## 3. 物理感与惯性动效（Physics-Based Motion）

- **状态**：已完成首轮落地（本地提交在 `feat/aurora-brand-ui`，尚未推送部署）
- **已完成范围**：弹簧预设统一迁到 `src/primitive/motion.ts`，提供 `snappy` / `gentle` / `drawer` / `popover` / `stage` 五组真实刚度、阻尼、质量参数（旧 `SPRING_OVERLAY` 移除）。应用根层 `MotionProvider` 已挂载 `<MotionConfig reducedMotion>`（跟随系统偏好与 `ui.motion`），并把 `ui.motion=reduce` 同步到 `<html data-motion="reduce">`。落地点：侧栏折叠与 Inspector 停靠宽度改为弹簧推动（网格列改为 auto 轨道，由容器宽度弹簧驱动）；Inspector 停靠 / 浮层 / 手机底部抽屉滑入滑出；对话框与命令面板弹簧展开；手机导航抽屉弹簧滑入；主舞台视图切换由缓动曲线改为 `stage` 弹簧；标签与导航高亮沿用 `snappy` 弹簧。
- **设计方向**：界面元素的位移动效改用带重量与惯性的弹簧物理曲线，取代机械的线性缓动，让面板展开、抽屉滑入与视图切换具有“在空间中推动实体面板”的流畅手感（需尊重减弱动态效果设置）。

## 4. 呼吸感与生命力界面（Breathing / Living Interface）

- **状态**：已完成首轮落地（本地提交在 `feat/aurora-brand-ui`，尚未推送部署）
- **已完成范围**：`src/styles/motion.css` 在外框底色之上、各区域之下加一层背景光场（`--app-backdrop`），以 22 秒周期、≤3.5% 幅度极慢漂移并轻微明暗呼吸；glass 主题只做极淡叠加，保持原有通透度。活跃状态指示点（`animate-node-pulse`、`animate-breathe`）改为只动 `opacity` 与 `transform` 的呼吸脉冲，替代原先不走合成层的 `box-shadow` 扩散。`prefers-reduced-motion: reduce` 与 `ui.motion=reduce` 下彻底停止上述微动。
- **设计方向**：在静置状态下，数据状态与极光视觉背景保持极轻微、克制的持续微动，让控制台呈现出有机、活跃的生命力而非冰冷死板的静态画面，同时严格控制 GPU/功耗开销与视觉干扰度。

## 5. 共享元素无缝变形（Shared Element Morphing）

- **状态**：已完成首轮落地（本地提交在 `feat/aurora-brand-ui`，尚未推送部署）
- **已完成范围**：新增 `src/primitive/shared-element.tsx`（`SharedLayoutGroup` / `SharedSurface` / `SharedContent` / `SharedPiece`）与 `src/primitive/shared-id.ts`，基于 motion 的 `LayoutGroup` + `layoutId` 与 `src/primitive/motion.ts` 的 `stage` 弹簧。服务布局路由 `/services` 挂载共享 `LayoutGroup`；服务列表卡的卡片表面、状态球与名称分别与服务详情页头的表面、状态球与名称共用 layoutId，进入与返回时平滑变形衔接，容器内部内容用 `layout="position"` 反向校正避免文字拉伸。详情数据未返回时，加载态页头先用路由参数中的服务名接住共享名称，变形不必等数据。页头共享表面落位后以 opacity 短暂显形再隐去。减弱动态效果（系统 `prefers-reduced-motion` 或 `ui.motion=reduce`）时不挂 layoutId，直接切换。证书、审计、站点等详情经 portal 进入右侧 Inspector 且列表行仍留在原地，同一 layoutId 两端同时可见会互相争抢，因此本轮未接入，留待第 9 条主从分栏时再设计。
- **设计方向**：从列表条目或卡片（如证书、服务、节点）进入详情工作台时，不再做生硬的整页跳转，而是让卡片在原地展开并平滑铺满主舞台，如同镜头推进一般，详情数据从原有几何形态中自然生长出来，营造电影分镜般的连贯转场体验。

## 6. 视差景深层次（Parallax Depth）

- **状态**：已完成首轮落地（本地提交在 `feat/aurora-brand-ui`，尚未推送部署）
- **已完成范围**：新增 `src/primitive/stage-parallax.ts`，在捕获阶段监听主舞台 `#main` 内滚动区的滚动，用 rAF 节流把滚动量换算为 `--stage-scroll-y` 与三层位移变量写入 `<html>`：背景光场层 `--stage-parallax-back`（速率 0.07，上限 26px）、页头氛围光晕层 `--stage-parallax-mid`（速率 0.035，上限 12px）、前景内容 `--stage-parallax-fore`（速率 0.012，上限 4px），方向与滚动相反、幅度钳制，克制不晕眩。位移只用 CSS `translate` 属性，与背景漂移的 `transform` 动画叠加而不互相覆盖，零布局重排；页头氛围层放在页头伪元素与服务详情页头光晕上并向外扩 16px，避免位移露出空边。舞台外的滚动（侧栏等）不影响变量，视图切换替换滚动区时重新取值。减弱动态效果时停止监听并全部归零，CSS 同步 `translate: none`。由 `src/primitive/StageEffects.tsx` 在应用根层安装。
- **设计方向**：在滚动与视图移动时，背景极光光带、中景主体内容与前景关键指标按不同速率产生轻微视差位移，构建真实的三维空间景深，避免流于平面的假立体效果（需兼顾性能与减弱动态效果偏好）。

## 7. 光影交互编排（Light Orchestration）

- **状态**：已完成首轮落地（本地提交在 `feat/aurora-brand-ui`，尚未推送部署）
- **已完成范围**：新增 `src/primitive/light-orchestration.ts`（根层 `StageEffects` 安装）：为 `Button`（含经它渲染的 `ActionButton`、`ConfirmButton`、输入确认按钮）、`HoldToConfirmButton` 与 `SpotlightCard` 标注 `data-light` 并加入 aria-hidden 的光影层。指针悬停时把相对坐标写入 `--pointer-x` / `--pointer-y`（rAF 节流），一团主题语义色柔光跟随指针；按下时从触点生成高光水波纹向外扩散并柔和回落，键盘触发（click detail 为 0）时从中心扩散；不可用按钮不产生波纹。光影层裁剪在圆角内并位于文字之下，不遮挡文字，也不裁剪焦点环。光源颜色由 5 套主题各自的 `--light-follow*` / `--light-ripple*` 令牌给出：亮色用低透明度品牌蓝，亮色玻璃用天蓝 / 薄荷青，避免脏灰与过曝白光；主按钮与危险按钮使用实色底上的白色高光。聚光卡保留原有指针微光，只叠加触点波纹。减弱动态效果时不生成波纹。
- **设计方向**：极光设计令牌不仅作为静态配色，而是作为会响应交互的流动光源——例如点击按钮或操作控件时，高光从触点向外如水波纹般扩散并回落，让整套界面像电影分镜一样华丽、灵动且流畅。

## 8. 一级页面布局重构与页头收紧

- **状态**：已完成首轮逐页重构（本地提交在 `feat/aurora-brand-ui`，尚未推送部署）
- **已完成范围**：`PageScaffold` 改为默认 56–72px 紧凑工作台页头并新增吸顶 `toolbar` 槽位；节点与遥测打破 7 层纵向堆叠将节点名录置顶；服务列表合并吸顶筛选与状态计数；证书整合横向到期态势带与吸顶筛选；审计日志与主机发现接入吸顶工具栏；通知中心收紧为紧凑收件箱；边缘网关消除拓扑卡与表格重复堆叠（新增拓扑流/表格视图切换）；运行时消除 Tab 与三卡重复导航；身份/SSO/JIT、系统信息全部撤掉大 hero；总览收紧态势头与主舞台纵向节奏。
- **问题**：除登录、设置与服务详情工作台外，共 9 个一级页面复用了约 210px 高的 `PageScaffold` 展示型大 hero，下方再纵向叠加二级标签、指标带与筛选条，导致首屏被严重挤压（节点页仅露约 1 行、证书页约 3 行、网关站点表直接被推至首屏外）。
- **评估结论**：滚动收缩头部并不适合全站通用，仅适合证书、审计、主机发现（通知中心可选）；服务详情、网关、设置、系统更适合全视口固定工具栏工作台、空间拓扑画布、左右分栏或静态紧凑页头。
- **拟定方向**：从源头撤掉列表页与工具页的展示型大 hero，默认改用紧凑工具栏/页头，将首屏空间优先让给核心业务数据与高频操作。

## 9. 顶级产品高阶交互模式演进

- **状态**：核心基础设施已完成首轮落地（动作级命令面板、固定收藏与最近访问、可缩放主从分栏）；其余探索项待后续排期（本地提交在 `feat/aurora-brand-ui`，尚未推送部署）
- **已完成范围**：
  - **动作级命令面板（`Ctrl/⌘+K`）**：支持分组展示固定收藏、最近访问、实时资源直达（服务、节点、证书、站点模糊检索跳详情）、页面跳转与快捷动作（5 套主题直切、声景开关、侧栏/详情面板切换、固定当前页、刷新当前数据、新建服务/站点/申请证书），离线或无权限时静默降级。
  - **固定收藏与最近访问**：`src/primitive/nav-memory.ts` 纯本机 `localStorage` 自动追踪最近访问（去重限 6 条）与固定收藏（上限 8 条），侧栏展开态空态零占位呈现、顶栏与命令面板支持一键固定/取消固定。
  - **可缩放主从分栏工作台**：`src/primitive/SplitResizeHandle.tsx` + `src/primitive/split-size.ts` 为服务详情主从分栏（宽屏左侧可搜目录 + 右侧详情联动，可收起）与停靠态 `Inspector` 检查器提供指针拖拽、双击/回车复位、键盘方向键微调、完整 ARIA `separator` 语义与 `localStorage` 宽度持久化，窄屏自动回退。
- **尚未实施的后续探索项**：网关变更差量与预演抽屉、队列型视图键盘巡检（`J/K`）、空间拓扑画布原型。
- **设计方向**：在现有基础版能力之上，按收益与复杂度分阶段引入成熟运维/效率产品的高阶交互模式：
  - **动作级命令面板**：将现有基础版 `Ctrl/⌘+K` 升级为可搜索具体服务、节点、证书并直接执行操作的动作面板；
  - **固定收藏与最近访问**：新增侧边/顶部快速直达入口，直接缓解高频跨模块切换成本；
  - **可缩放主从分栏工作台**：支持服务、节点列表与详情同屏联动并可拖拽调整比例，减少整页来回跳转；
  - **网关变更差量与预演抽屉**：在“应用到网关”等影响线上流量的操作前，展示清晰的增删改差量预览；
  - **键盘优先巡检**：为审计、发现、通知等队列型视图补齐 `J/K`、`Enter` 与单键快捷处理能力；
  - **空间拓扑画布原型**：针对网关 → 证书 → 服务 → 节点依赖关系先做可交互空间拓扑画布原型验证。


## 10. 总览页两阶段重构：可组合卡片网格与独立看板

- **状态**：一期与二期均已完成落地（本地提交在 `feat/aurora-brand-ui`，尚未推送部署）
- **一期（深化现有总览页为可组合卡片网格）**：把现有 `/overview` 深化为 Grafana 式“一扫即得”的高密度可组合卡片网格，聚焦节点健康、证书到期、网关流量与状态、最近告警/异常服务等核心维度；每张卡片具备微趋势（micro-trends）与清晰的语义状态色，并支持交互 tooltip 与点击跳转到对应模块。
- **二期（独立看板/仪表盘页，已落地）**：新增独立一级路由 `/dashboard`（`src/modules/dashboard/`），纳入侧栏核心域「总览」一步直达、收藏/最近访问与命令面板，并在 `/overview` 页头与快捷入口提供直达按钮；`/overview` 保持轻量工作台入口，`/dashboard` 专注高频巡检与实时多维可视化监控。
  - **无固定骨架落地**：`DashboardPage` 不套用 `PageScaffold`，自持顶部紧凑实时控制条（实时连接脉冲、节点范围筛选、15m/1h/6h/24h 时间窗映射 `node.telemetry.series`、自动刷新节拍与手动刷新、面板显隐与排序定制）+ 全宽流式监控画布。
  - **面板与数据边界**：核心 KPI 实时条 + 节点资源与网络遥测时序（ECharts 跨图十字准星联动）、节点健康与负载对比矩阵、服务运行态分布与异常清单、证书到期时间轴与剩余天数分布、近期告警与事件实时流；全部严格使用现有契约字段，不向后端写入未注册 setting key，看板布局/窗口/节点聚焦/刷新偏好均仅存 `localStorage`（`aircli.dashboard.prefs.v1`）；非管理员无权读取 `node.telemetry.series` 等接口时优雅降级为权限提示卡片，不报错白屏。
- **图表依赖评估**：评估已安装的 `echarts`（`^6.1.0`，经 `echarts/core` 按需 tree-shaking 引入）以及是否确有必要引入轻量配套库（如 sparklines/gauges），保持包体克制，并保证图表颜色与多主题令牌实时联动。
  - **评估结论（一期实测后）**：不新增任何第三方图表依赖，保持零冗余依赖。分布类交互图表（证书到期分档环形图、服务阶段环形图）复用 `src/components/charts` 中已有的按需 ECharts 封装（`echarts/core` + Line/Bar/Pie + Tooltip + CanvasRenderer），自带 hover tooltip；微趋势线、分段占比条与环形健康度仪表均为体量极小的自研 SVG，直接使用 CSS 语义令牌着色，切主题无需重绘即可跟随。对比额外引入 sparkline / recharts 等库：它们会重复打包绘图与坐标轴逻辑、增加包体，且需要各自的主题适配层，在 5 套主题实时切换下维护成本更高，没有不可替代的优势。
- **核心架构原则（无固定骨架约束 / No-fixed-skeleton）**：无论是总览卡片网格还是未来独立看板，都必须遵守“壳层只提供导航、主题与全局状态，内容模块完全拥有自身布局”的原则；不得由应用外壳强加固定的大 hero 或死板外框骨架，`/overview` 使用与其他工作台一致的紧凑页头，由 `OverviewPage` 自身组织卡片网格。

## 11. 全站操作区精修：按钮堆砌扫描与逐页差异化方案

- **状态**：已完成首轮落地（本地 `feat/aurora-brand-ui` 分支，未推送部署）
- **通用根因**：`Button` 与 `ActionButton` 在不可用时默认禁用占坑而非隐藏，导致“全部常驻”的操作区出现大量灰色占位按钮，高危操作与高频操作混排。
- **分级与差异化改造方案**：
  1. **服务详情页头（Docker / Compose，严重堆砌）**：桌面端右侧两排最多平铺 15 个按钮（生命周期 5–6 个 + 容器操作 9 个），`重建` 还混在删除组，且 Compose `up`/`down`/`pull` 缺中英文文案。方案：改为「状态感知主控胶囊」（运行态 `[重启 ▾ | 停止]`、停止态 `[启动]`、暂停态 `[恢复 | 停止]`）+ 基于已安装 `radix-ui` 零依赖封装的 `⋯` 意图分组菜单（运行控制 / 容器与网络 / Compose / 红色危险区）；`清空日志` 就近下沉日志标签页工具栏，`开机启动` 同步改概览属性开关；先补齐 Compose 三个操作的中英文文案。
  2. **SSO · OIDC 签名密钥卡（中度拥挤）**：3 个「轮换 EdDSA / ES256 / RS256 密钥」高危按钮并排平铺。方案：改为密钥清单 + 单一「轮换密钥 ▾」下拉选算法 + 影响预演；业务用户卡片删除默认弱化为悬停变红图标。
  3. **服务日志工具栏（中度拥挤）**：8 个范围分段 + 搜索框 + 2 个开关 + 3 个按钮挤满一行。方案：常用范围直出、其余收进下拉，`时间`/`折行` 收进「显示」菜单，补 `/` 搜索与 `f` 跟随快捷键，并预留 `清空日志` 就近入口。
  4. **站点详情检查器底栏（中度拥挤）**：「编辑站点」紧挨红色「删除站点」。方案：弹性间距左右隔离（或删除收进 `⋯`），改动未生效时在底栏上方上下文浮出「应用到网关」；同步把网关页硬编码「拓扑流」接入 i18n。
  5. **内部通道证书头部（中度拥挤）**：「刷新」紧挨红色「吊销并换发」。方案：头部只留「刷新」，吊销移至当前代或 CA 卡片底部独立危险条，配指纹/序列号摘要二次确认。
  6. **轻度优化项**：运行时镜像分组卡把删除/清理收进卡片 `⋯`；节点详情危险区两个红色按钮改为上下带后果说明双行；Docker 发现行默认只露主操作，`忽略` 悬停露出或进 `⋯`；设置页硬编码「安全相关」接入 i18n。
  7. **其余页面**（证书列表/详情、审计、通知、系统、身份与权限、JIT、主机发现主视图等）：结构合理，无需硬改。

## 12. 三档渐进式自由度主题引擎架构与旗舰版玻璃主题（Liquid Glass 2.0）

- **状态**：阶段 1–4 已全部落地完成（本地 `feat/aurora-brand-ui` 分支，未推送部署）
- **背景与架构判断**：纯 CSS Token 覆盖约 80% 基础视觉差异，但在光学折射、多层非均匀高光、环境光场舞台、材质渲染管线分级降级与动效物理性格上存在真实天花板；同时若像 Obsidian 那样放开任意深层 CSS 覆盖内部 DOM，会导致每次结构演进主题大面积崩坏、对比度与性能失控。因此采用「Headless 逻辑与视觉契约彻底解耦 + 三档渐进式自由度（Progressive Freedom）」主题插件引擎，并将完整旗舰版玻璃主题（Liquid Glass 2.0）作为首套全能力标杆主题同步落地验证。
- **硬性内核契约（不可突破）**：
  - 业务组件永远不写 `if (theme === ...)`，只消费语义状态与公开稳定的 `data-surface` / `data-part` 契约；
  - 无障碍键盘交互、后端确认档位、核心前景/背景 WCAG 对比度下限、`prefers-reduced-motion` / `prefers-reduced-transparency` 降级通道由引擎与自动化单测兜底。
- **三档渐进式自由度（统一 `ThemePlugin` 接口）**：
  1. **Tier A · 参数推导档**：提供少量 OKLCH 种子参数（Base / Accent / Contrast / Radius / Density），引擎自动派生语义 Token、表面阶梯与图表色板，自动过对比度断言。
  2. **Tier B · 材质与舞台档**：按 `chrome | canvas | panel | elevated | overlay` 语义表面绑定材质渲染管线（内置 Tier 0 实色 → Tier 1 多层模糊玻璃 → Tier 2 运行时探测折射降级），并支持主题注册专属 `StageRenderer`（动态光场、环境采样、微距颗粒、视差）及专属 Motion / Soundscape 预设。
  3. **Tier C · 受控完全自由度档**：将核心 UI 原语（`Button`、`Card/Panel`、`Sidebar`、`Topbar`、`Dialog`、`DropdownMenu`、`Tabs`、`Input` 等约 15 个壳层原语）拆分为 Headless 逻辑层 + 可替换 Skin Renderer；复杂或旗舰主题可在 `ThemePlugin.skins` 中用纯 React / SVG / Canvas / WebGL 替换视觉壳，100% 继承底层交互与安全确认，并通过 TypeScript 编译期强类型约束避免升级静默破坏；主题样式严格限定在 `@layer theme-override` 内，且复杂主题包支持动态 `import()` 按需懒加载（未启用用户 0 KB 开销）。
- **四阶段落地计划**：
  1. **阶段 1（引擎内核收口 · ✅ 已完成）**：建立集中式 `ThemeManifest` / `ThemePlugin` 注册表与 `applyTheme` 根属性同步；显式声明 `@layer theme, base, tokens, components, utilities, materials, theme-override` 优先级，清掉 `materials.css` 与 `motion.css` 全部 `[data-theme=...]` 硬特判并收口为 `data-surface-mode` / `data-stage` / `data-material-tier` × `data-surface` 通用材质管线；在 `architecture.test.ts` 增加全主题 WCAG AA 对比度与 CSS 分层/业务模块主题隔离自动化守卫。
  2. **阶段 2（Tier C 受控自由度层 · ✅ 已完成）**：已在 `src/theme/` 扩展强类型 `ThemeSkinMap` / `ThemeRuntimeBundle` / `ThemePlugin.loadRuntime` 与带竞态保护及 `onMount` 清理的 `runtime-loader.ts`，通过 `useThemeSkin` / `useThemeStage` 接入 `Button`、`Card`、`SpotlightCard`、`DropdownMenuContent`、`DialogContent`、`Sidebar`、`Topbar` 与 `AppShell` 舞台挂载槽，并补齐 `skin-runtime.test.tsx` 与 `architecture.test.ts` 边界守卫。
  3. **阶段 3（完整旗舰版玻璃主题 Liquid Glass 2.0 · ✅ 已完成）**：
     - 专属动态舞台：柔和流动的多光源天青/日光环境光场 + 细腻光学颗粒 + 滚动微视差；
     - 三级光学折射管线：Tier 0（减弱透明/低配）瓷白实面保底；Tier 1（Safari / Firefox 通用）多层通透光学玻璃 + 顶边镜面亮线 + 弥散彩影；Tier 2（Chromium 运行时脚本能力探测，绝不依赖会误判的 `@supports`）在悬浮导航壳层、胶囊主控条与浮层菜单启用真实 SVG `feDisplacementMap` 液体折射与微妙色散，内容区表格与核心指标严守高可读稳定内层红线；
     - 专属玻璃原语皮肤：玻璃主控胶囊、指针追光折射边框、流体弹簧动效曲线与清脆玻璃声景。
  4. **阶段 4（全量回归与跨浏览器/性能验收 · ✅ 已完成）**：全量 `npm run check` / `npm run build` 零错误零警告通过，5 套主题 WCAG AA 对比度断言全绿，`check-dist.mjs` 独立分包与首屏体积预算校验通过，1440×900 Playwright 多主题与性能 HUD 视觉截图验收完成。

## 13. 前端性能模块：实时性能监控与代码级性能优化引擎

- **状态**：已落地完成（本地 `feat/aurora-brand-ui` 分支，未推送部署）：内核内聚在 `src/primitive/perf/`（`types.ts` / `prefs.ts` / `telemetry.ts` / `governor.ts` / `perf-context.ts` / `PerfProvider.tsx` / `PerfHud.tsx` / `perf.test.tsx`），设置页诊断分区位于 `src/settings/PerformanceSettingsPanel.tsx`（`/settings/performance`），并完成 `LogsView.tsx` 虚拟窗口与 `EChartBox.tsx` rAF ResizeObserver 节流及 `scripts/check-dist.mjs` 体积与分包守卫。
- **双轨定位**：将「看得见的性能监控」与「跑得稳的代码级性能优化」做成一等架构模块，确保在高密度大盘、长日志流与旗舰玻璃折射等高表现力主题下，始终维持 60fps 电影级流畅度。
- **轨道 A · 前端性能监控与自检模块（Diagnostics & Telemetry HUD）**：
  - **零开销按需开启**：默认关闭且仅存本机 `localStorage`（绝不向后端写入未注册 setting key），开启后提供轻量悬浮 HUD 与「设置 → 性能与诊断」面板；
  - **核心可观测指标**：真实 Web Vitals（INP、LCP、CLS）、实时 FPS 与连续掉帧计数、浏览器 Long Task（>50ms）统计、当前生效的主题材质降级档位（Tier 0 / 1 / 2）、TanStack Query 请求耗时分位与缓存命中/失败率、以及可用环境下的 JS Heap 内存趋势；
  - **开发与排障支持**：支持一键导出本机性能快照 JSON，便于定位复杂主题或高频页面的渲染瓶颈。
- **轨道 B · 代码级性能优化与自适应降级引擎（Runtime Performance Governor）**：
  - **渲染与合成层自适应守卫（与第 12 条主题引擎联动）**：通过轻量 rAF 帧间隔与 Long Task 采样器，当检测到持续掉帧或低电/高负载设备时，自动触发主题材质与舞台平滑降级（Tier 2 折射 → Tier 1 模糊玻璃 → Tier 0 实色，并暂停非必要呼吸/视差动画），防止 GPU 过载；
  - **高频数据与大列表优化**：为实时日志流、审计长列表、大节点/服务表评估并落地窗口虚拟化（Virtualization）、精确选择器订阅与 React 渲染热路径隔离，避免轮询/SSE 推送触发整页重绘；
  - **图表与动画预算治理**：统一 ECharts 实例按需懒加载、`ResizeObserver` 节流与切页自动释放；所有动画严格限制在 `transform` / `opacity` 合成层，零布局重排；
  - **构建期体积与回归守卫**：在 `scripts/check-dist.mjs` 中建立首屏与关键路由 chunk 体积预算阈值（gzip 上限）及复杂主题独立分包校验，防止无意引入大依赖拖慢首屏。

## 下一阶段工程与质量铁律（适用于第 12–13 条及后续改造）

- **极致架构与模块边界**：严格高内聚、低耦合、单向依赖；主题引擎、性能治理、基础原语（`src/primitive/*`）与业务模块（`src/modules/*`）边界清晰，禁止 `common`/`utils` 杂物桶，禁止跨层穿透。
- **代码与组件质量**：组件职责单一、Headless 逻辑与视觉皮肤彻底解耦、强 TypeScript 契约约束、杜绝巨石组件与重复实现；每批配套单元测试与 `architecture.test.ts` 架构守卫。
- **CSS 样式工程质量**：严格遵守 CSS `@layer` 层次（`tokens` / `materials` / `theme-override`），彻底消灭未分层硬覆盖、散落 `[data-theme=...]` 特判、`!important` 滥用与死样式；样式只消费公开语义 Token 与 `data-surface`/`data-part` 契约，动画仅限合成层属性（`transform`/`opacity`）。
- **开发阶段零向后兼容**：演进直接切到最终干净架构，不保留旧变量名、旧 CSS 类、旧接口别名、兼容垫片或过渡死代码；同步重写相关测试与文档。
