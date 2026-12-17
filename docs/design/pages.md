# 页面结构与导航

实现位置：`src/routing/routes/`（文件式路由，路由结构的唯一来源）、`src/modules/<模块>/manifest.ts`（每页一个清单：导航、命令面板、面包屑的元数据）、`src/modules/registry.ts`（注册表）。

## 1. 导航与路由

- 路由用 TanStack Router 文件式路由 + 浏览器 history，路由层是独立模块 `src/routing/`，其他代码只用它的接口（platform.md 第 5 节）。新增模块 = 建模块目录 + 写 manifest + 加进注册表 + 在 `src/routing/routes/` 加路由文件；测试检查每个清单路径都在生成的路由树里。
- 模块清单声明 `requires`（读 op，个人页为 null）。没有读权限的模块在导航里始终显示，呈禁用、不可点击状态：导航项渲染为 `aria-disabled="true"` 的非链接元素，仍在焦点顺序里；悬停或聚焦时显示原因，原因同时写进 `aria-description`；命令面板里的同一模块也显示为禁用项，带同样的原因；不用锁形图标。这是固定设计，不进配置。通过直达链接进入时，页面门禁不跳转，外框照常，内容区显示“无权查看”和服务端说明。
- 分组（侧栏顺序）：

| 分组 | 页面 | 路由 | 读权限（决定导航项是否可读的 op） | 页面用到的 op |
| --- | --- | --- | --- | --- |
| 运行 | 总览 | /overview | `system.health` | `system.health`、`cert.list`、`service.monitor.findings`、`audit.authz.list`、`notify.count`、`gateway.status`、`service.list` |
| 运行 | 服务 | /services（含收养向导 /services/adopt、发现 /services/discovery） | `service.list` | `service.list/show/logs/stats/candidates/unit`、`service.start/stop/restart/reload/enable/disable`、`service.adopt`、`service.discovery.*`、`service.monitor.*`、`service.ext.docker.*`、`service.ext.kube.*` |
| 接入 | 网关和站点 | /sites | `gateway.status` | `gateway.status`、`gateway.site.list/set/delete`、`gateway.apply`（网关是控制服务子进程，没有安装、重启、卸载 op） |
| 接入 | 证书 | /certificates | `cert.list` | `cert.list/show/import/delete/acme`、`cert.channel.list/revoke`（远程命令行客户端证书 `cert.remote_cli.*` 在身份 › 凭据与集成） |
| 安全 | 身份和角色 | /identity | `identity.account.list` | `identity.account.*`、`access.show`、`access.role.*`、`access.explain`、`identity.oidc.client.*`、`identity.oidc.key.*` |
| 安全 | 审计 | /audit | `audit.authz.list` | `audit.authz.list/verify`、`audit.exec.list/verify` |
| 观测 | 通知 | /notifications | `notify.list` | `notify.list/count/read/unread/read_all` |
| 运行 | 发现 | /services/discovery | `service.discovery.items` | `service.discovery.items`、`service.discovery.config.get/set`（服务根）、`service.discovery.pending/ignore/run`（Docker 自动发现）、`setting.system.set`（`discovery.docker.mode`）、`service.monitor.findings/scan/check/observe/alerts` |
| 系统 | 运行时 | /runtimes（→ /runtimes/systemd）、/runtimes/$kind | 运行时状态卡、磁盘占用、引擎配置（预演 / 应用）、镜像 / 网络 / 卷的运行时扩展（S7） | 运行时状态（四态）与引导、`runtime.start`、`runtime.ext.docker.*` |
| 系统 | 设置（个人与系统配置项） | /settings/$category | —（所有账号可进；系统类别按授权禁用） | `setting.catalog/show/set/reset`、`setting.system.show/set`、`setting.lock.set/clear` |
| 系统 | 系统信息 | /system | `system.config.show` | 同左 |
| 开发 | 设计样张（只在开发模式） | /showcase | — | — |

读权限直接用 op 名：控制服务按账号对该 op 的授权结论（`access.explain`）决定导航项是否可读，前端不另起权限名。写操作的确认档（普通写 / 高危）由操作表的确认档（`Spec.Confirm`）下发，前端不写死。

### 1.1 路由树与 app-shell 区域

```text
/login                                  登录（外框之外；?redirect=）
/                                       → 重定向 /overview
/_shell                                 无路径布局：AppShell 外框只渲染一次，业务路由都在主区 Outlet 里
  /overview
  /services                             服务统一列表：systemd / Docker / K8s 一张表（?q &phase[] &runtime[] &group &sort &dir）
    /services/adopt                     收养向导（?source=unit|container|process &ref（进程是 PID） &target &home &group（只有进程收养新建服务时） &env[] &step=object|service|preview）
    /services/discovery                 发现与行为（?view=findings|items|docker|roots &state=all &severity &kind &category &root &q）
    /services/$name                     详情布局：固定头部（相位、运行时标签、来源、通用操作）；默认标签是概览
      /services/$name/logs              （?since=<unix>：深链的起点）
      /services/$name/metrics           资源（默认实时；服务开启指标采集后按时间范围展示采集的时序与正在触发的告警）
      /services/$name/x/$panel          运行时特有标签（systemd.unit 是前端自己的页；声明的面板有 docker.top、docker.logs、kube.pods、kube.related、kube.hpa、kube.history）
  /runtimes                             → /runtimes/systemd；运行时四态与引导（不是配置项，不进 /settings）
    /runtimes/$kind                     systemd | docker | kube
  /identity                             → /identity/accounts
    /identity/accounts                  （?q &role）
      /identity/accounts/$account
    /identity/roles
      /identity/roles/$role             （?version &diff）
    /identity/credentials                    OIDC 客户端、签名密钥、远程命令行客户端证书（?kind=client|key|remote）
      /identity/credentials/$kind/$id
  /audit                                （?layer=authz|exec &account &op &target &entry &request &result &range &from &to &limit）
    /audit/$layer/$seq                  审计条目详情
  /certificates                         站点证书（?kind=acme|import &expiring=30|14|7 &q）；?view=channel 内部通道 CA 与控制服务的内部通道证书
    /certificates/$name
  /sites                                站点与网关状态
    /sites/$name
  /notifications                        （?unread &severity）
    /notifications/$id

  /settings                             → 第一个可见类别（一般是 /settings/appearance）
    /settings/$category                 类别来自 setting.catalog（?scope=system 区分同名的系统类别）
    /settings/sessions                  我的登录会话（“个人”组里的非配置项页面，所有账号都能进）
  /system                               系统信息（只读，system.config.show）：主机代理与控制服务的配置文件设置、内部通道证书代次
  /showcase                             设计样张（只在开发模式挂载，不进生产包）
```


| app-shell 区域 | 对应的路由形态 | 例子 |
| --- | --- | --- |
| 侧栏导航 | 一级路由，一项对应一个 `/_shell` 下的一级路径 | `/services`、`/runtimes`、`/identity`、`/audit` |
| 主区列表 | 列表路由；筛选、排序、分组、搜索都在 URL 搜索参数里，刷新和分享链接都能还原 | `/services?runtime=docker&phase=failed&group=runtime`、`/audit?layer=authz&account=zhu` |
| 详情（列表右侧分栏，宽度不足时进详情面板 Inspector） | 子路由；只是临时查看、不值得独立地址的用搜索参数 | `/services/nginx`、`/identity/roles/member?version=3`、`/audit/authz/1024` |
| 详情里的标签页 | 子路由，每个标签一个路径 | `/services/nginx/logs`、`/services/web/x/docker.image` |
| 向导、对话框 | 列表布局下的子路由，步骤在搜索参数里；后退键回上一步，关闭回列表 | `/services/adopt?source=container&ref=web&step=2` |

- 服务管理：`/services` 布局用 SplitView 渲染两栏，左栏是列表（头部固定，行在 ScrollRegion `services.list` 里），右栏是 Outlet；`$name` 布局在右栏渲染固定头部和标签条，标签内容各自滚动（`services.tab`，日志区自己是一个滚动区）。宽度 < 1280 时只显示一栏：没选中显示列表，选中了显示详情（头部有“返回服务列表”），路由不变；不进详情面板，因为日志和资源需要整块宽度。`runtime[]` 过滤只在探测到装了两种以上运行时时显示（见“服务”节的运行时类别）；通用标签是概览、日志、资源，运行时特有标签排在后面（systemd 的 Unit）。
- 切换选中项或标签时，列表因为布局路由不重挂而保持滚动位置；标签内容区导航后回顶，后退时按历史恢复；日志区不参与自动恢复，跟随模式由日志组件自己管理。
- 运行时设置：`/runtimes` 列出全部运行时及状态；未安装的显示官方安装文档链接，不提供安装按钮；已停止的提供“启动”（按住确认）。
- 身份认证与授权：账号、角色、凭据与集成各是“列表 + 详情子路由”；角色版本和差异用 `?version`、`?diff`，回滚、重置的差异预览也由这两个参数驱动。
- 审计：`/audit` 列表的全部过滤条件在搜索参数里；条目详情 `/audit/$layer/$seq` 默认进详情面板。其他页面的“查看审计”入口就是带过滤参数的 `/audit?...` 链接（站点页 `target=site:<名>`、证书页 `target=cert:<名>`、账号页 `account=`、角色页 `op=access.role.`）。后端给网关站点和证书类操作记具体对象（`site:<名>`、`cert:<名>`、`channel_cert:<通道>`、`remote_cli_cert:<远端>`；证书用名字不用指纹，续期后指纹会变），所以这两页的链接直接缩到单个站点或证书。
- 深链（CLI 输出、通知、审计详情都用这些 history 路径，由 `buildHref` 生成）：`/services/<名字>`、`/services/<名字>/logs?since=<unix>&instance=<实例>`、未登记容器 `/services/adopt?source=container&ref=<容器名>`、K8s 工作负载 `/services/<名字>/x/kube.pods?instance=<pod>`、审计条目 `/audit/authz/<seq>`、按请求过滤 `/audit?request=<请求 ID>`、`/runtimes/docker`、`/certificates/<名字>`、`/sites/<名字>`、`/notifications/<id>`。

## 2. 各页信息结构

通用骨架：页头（分组小标题、页面标题、一句说明、页面级操作）→ 内容区；列表 + 详情页面用两栏 ScrollRegion，选中项的详情也可推到右侧详情面板。

### 登录
- 外框之外，整屏不滚动。宽屏左侧品牌标语（type-brand，品牌渐变文字）与所在服务器地址，右侧玻璃登录框；窄屏只留登录框。
- 背景：主题环境光 + 冷暖双光 + 等高线（靠近登录框的一片被航迹青照亮，四周压暗）；一道航迹从左下划向登录框，首次出现时描线，之后一小段亮光沿航迹循环，终点节点在框左缘。减少动效时全部静止。
- 表单：账号、密码（可显示）、验证码（常显、选填）。后端对账号不存在、密码错、验证码错、暂时锁定给同一个拒绝，页面也只给同一句提示，并清空密码和验证码。离线、其他错误分别提示，带请求 ID。
- 成功后整页跳到 `?redirect=`（只接受站内路径，缺省 /overview）。任一请求返回 401 时外框带当前地址跳来这里。

### 总览
- 一屏看全局，每张卡只读自己模块的真实数据源，没有读权限的卡写明原因（不隐藏），有权限才去读数据：
  - 主机代理（`system.health`，所有登录账号）：操作数、已回滚、未完成，执行审计哈希链状态；链接到执行审计。
  - 证书（`cert.list`）：30 天内 / 7 天内或已过期的张数、最近到期的一张；链接到 `/certificates?expiring=30`。
  - 发现（`service.monitor.findings`，admin）：未解决的警告与提示、最新一条警告的对象。
  - 通知：收件箱的未读数与最新一条（与顶栏铃铛同一份状态）。
  - 最近的请求（`audit.authz.list` 读最近 100 条记录，按请求配对，显示 8 个；详情链接带 `range=all`）：时间、账号、操作、结果，点进审计详情。
- 网关：进程相位、代次、沙箱与站点数（`gateway.status`，每 10 秒重读）；退避中写下次重试，沙箱不可用写原因，控制服务没配置网关时写明；点进 /sites。
- 服务（`service.list`，每 5 秒重读）：运行中 / 全部 / 需要处理（失败、降级、状态不明）的数量，列出前三个需要处理的服务；点进 /services。进入总览需要 `system.health`。
- 快捷操作暂不做：服务操作在服务详情里，有能力描述符和资源级权限，总览不重复。
- 视觉：唯一使用 hero 光晕 + 航迹线的业务页。

### 服务
数据都来自后端 S1（2e5b127）、S2（9f619d3，Docker 运行时）、S3（04a6a2a，Docker 生命周期与容器收养）、S4（7c035c6，进程收养）S5（f90e9f9，Docker P2 与运行时扩展机制）与 S6（5d8c067，Kubernetes 运行时）的控制服务 op：`runtime.list`（运行时探测）、`runtime.start`、`service.list`（每 5 秒重读）、`service.show`（详情，每 5 秒重读）、`service.logs`、`service.stats`、`service.candidates`、`service.adopt`、`service.unit` 、六个生命周期写 op 与扩展 op（`service.ext.docker.<名字>`、`service.ext.kube.<名字>`）。实现位置：`src/modules/services/`。
- 列表（左栏）：相位圆点、名字、unit（容器显示镜像）、运行时标签、最近变化（`changed_at`，用统一的时间格式写在运行时标签下，后端没有记录即 0 时不显示）、开机启动；已安装的服务期望运行却停着或失败（或期望停止却在跑）时标“偏离期望”；Docker 自动发现登记、还没接管的服务标“自动发现”。头部有相位分布条、搜索（名字、unit、服务根、分组）、相位筛选（只列出现的相位，带数量），都在地址里（`?q &phase`）；要处理的排在上面。宽度存 `service.list_width`，分隔条拖动或方向键调。
- 概况（没选中服务时的右栏）：相位环、需要处理的服务（带后端原因）、运行时卡片（`runtime.list` 的探测状态、版本、端点、原因和服务数；停着的给管理员“启动”，`runtime.start`、点击确认）、可收养的对象数（unit、容器、进程分开计数；有 `service.candidates` 权限才显示）。
- 详情头部：运行时、来源（AirCreach 管理 / 已收养 / 仅登记）、服务目录位置（服务根 / 分组）、自动发现标记（“自动发现 · 仅观察”或“已接管”）、特权、未安装；名字与相位、systemd 的 active/sub 状态或容器的 status/health、unit 名或容器名与短 ID、相位原因；自动发现登记、未接管（`auto && !pinned`）的服务另有一行说明（行为监控关闭、对象消失超过宽限期会回收）和“接管”入口（带收养权限时：去收养向导，`source=compose|container &ref &target=<服务名> &step=service`，用它的名字收养就是接管，转为收养并固定）；systemd 显示主进程、重启次数、端口、运行身份、开机启动，容器显示镜像、重启次数、端口映射、重启策略、启动时间。问不到运行时（没有能力描述符）时显示一条警示，全部操作不可用。
- 操作（启动、停止、重启、重载、开机启动 / 取消开机启动）：能不能点只看能力描述符（`capabilities.ops`，后端已按相位收紧，不能时显示后端原因）和权限快照（`service.<动作>` 按服务名做资源级判定，确认档来自快照，现为点击），决定 30，不另做约束层。开机启动按 unit 文件状态只显示该做的那个，状态说不清（static 等）时两个都显示。
- 概览标签：期望与实际（运行、开机启动逐项对照）、实时资源（CPU、内存迷你趋势）、运行状态（systemd、Docker 或 Kubernetes 的原生报告）、规格（说明、服务目录位置、来源、最近变化、端口、依赖、修订、例外审批、产物摘要、是否落后于契约）、unit 来源（unit 文件、drop-in 清单、用户与组、工作目录、启动命令）。
- 日志标签：工具条固定（最后 100 / 500 / 1000 / 2000 行或最近 10 分钟 / 1 小时 / 4 小时 / 1 天、正则搜索、时间、折行、跟随、刷新），日志区独立滚动、等宽。第一页按 `service.logs_tail` 读最后 N 行或某个时刻之后；跟随时每秒带后端给的游标读新行（`logs.follow` 能力允许时），内存最多留 5000 行；滚到上面时不再贴底，浮出“回到最新（N 条新）”；后端截断（2000 行或 1 MiB）时写明。时间、折行、默认行数都是用户设置。
- 资源标签：每 2 秒一次 `service.stats`，最近 5 分钟只在内存里（切标签页不丢，离开服务就丢）；CPU 按相邻两次累计时间之差算（一个核 = 100%），内存带上限环，任务数，磁盘与网络速率；运行时不记的计数（-1）写“不记录”；能力描述符说不支持时写后端原因。
- Unit 标签（systemd，`/services/$name/x/systemd.unit`）：AirCreach 写在 unit 上的 drop-in 原文（`service.unit`，只有管理员能读，没有权限时写原因）。
- 收养向导（`/services/adopt`，对话框，头和底部按钮固定、中间滚动）：选对象（`service.candidates` 的 unit、容器、工作负载、进程分四组；工作负载一行显示命名空间/种类/名字和后端的摘要，`observed` 非空（被 Argo CD 之类的 GitOps 管着）的写“观测到：<工具>（只能登记）”，仍可选，选了之后后端拒绝收养，原因（AIR-SAFETY-CHECK）原样显示在命名一步；blocked 的灰掉并写后端给的原因；已被服务认领的 unit 灰掉（“已归属服务 X”），已被认领的容器、compose 项目、工作负载标“已归属 X”仍可选；进程一行显示 PID、命令、用户、已运行时间、子进程数、监听端口、工作目录和 cgroup）→ unit：选接手的服务（只能选已创建、未安装的 AirCreach 服务，名字和服务目录取自它；没有时给“新建服务”入口）；容器：不用先创建，填服务名（默认取容器名改成合法服务名，即时校验格式、保留名和重名，以服务端为准）（收养的容器没有服务目录，不选服务根）；同名容器已有 docker 服务时就是换绑，名字取它、锁定；候选带 `service`（已认领它的服务）时名字锁定为那个服务，那个服务是自动发现登记、未接管的就是接管（说明转为收养并固定，发现不再刷新或回收）；工作负载：同样不用先创建，填服务名（默认取工作负载名改成合法服务名），同一个工作负载（命名空间、种类、名字都一样，UID 变了也算，是删了重建）已有 kube 服务时就是换绑，名字取它、锁定；UID 与副本数由后端从集群读；进程：同样不用先创建，填服务名（默认取程序文件名）、选服务目录（受管服务根，默认选中后端标记的默认根 `roots[].default`；看不到根列表的人只读显示“默认根”、不带 home，由后端放进默认根；根的布局要分组时填分组，下面预览服务目录）、按名字勾选要带进服务契约的环境变量（只显示名字，值前端拿不到、也不显示；后端预览里的契约环境变量本来就是脱敏的，前端只取名字；名字像密钥的由后端拒绝），名字是已创建、未安装的 managed 服务时交给它（服务目录取自它、不带环境变量与 home / group，契约必须和进程完全一致） → 预览（`service.adopt` dry run，显示后端消息、契约与预览摘要；工作负载另显示命名空间、种类、名字、UID 与记录的副本数；进程另显示命令、运行目录、运行身份、带进契约的环境变量名、要停掉的进程与子进程、监听端口、cgroup；所有来源都列后端回答里的计划步骤 `steps`（意图名，按后端的顺序：登记服务，进程再加写 drop-in、启用、停掉进程、启动；认得的意图写成人话，不认得的原样显示），进程再列后端的说明：停机窗口、输出去向、失败时回滚并把进程按原样拉起、需要先批准等）→ 用户点“确认收养”并按住确认（`service.adopt` 的确认档是长按，B-1 起；设置里确认方式为输入时输入操作名），才带着预览摘要发正式请求。没有自动收养；预览之后对象有变化时后端拒绝，要重新预览；刷新页面后预览不保留，要重新预览。
- 运行时类别：来自 `runtime.list`（role-read，每次现探测，四态 not_installed / stopped / unreachable / ready）。not_installed 的运行时整类不出现：没有运行时卡片、没有运行时过滤项；只剩一种运行时时不显示运行时过滤。已经登记的服务不因运行时没装而藏起来，它的相位和原因照常显示。
- 只登记的服务与未安装的 managed 服务：后端把来源折进 `capabilities`，生命周期按钮全部不可点，原因就是后端那句（“service X is registered; AirCreach never changes it” / “service X is not installed”），读操作（日志、资源）照运行时的；前端没有按来源的特殊处理。
- Docker（S2、S3）：动作能不能点只看能力描述符：启动、停止、重启随容器状态（原因是后端那句“not while the container is …”），没有重载，开机启动与取消就是重启策略（S5 起：开机启动设 unless-stopped，取消设 no，已经是那样的那个不可点；头部“开机启动”看策略是不是 no），都不可点并写后端原因；日志和资源按 `capabilities.read`（停着的容器没有资源采样）。概览多一块“容器”：镜像与镜像 ID、端口映射、网络、挂载（类型、来源 → 目标、rw/ro）、标签。开机启动对照行只在 systemd 或期望里写了开机启动时显示。
- Kubernetes（S6）：运行时类别按 `runtime.list` 探测显示（`not_installed` 时整类隐藏，已登记的 kube 服务照样在列表里）；一个服务是一个工作负载（Deployment、StatefulSet、DaemonSet）。列表副标题是“命名空间/种类/名字 · 就绪/期望”，头部事实有工作负载、副本（就绪/期望）、镜像、管理者与 HPA；概览的“工作负载”块显示副本、就绪、已更新、可用、代次（已观测/期望）、选择器、镜像、HPA、标签和 Pod 列表，GitOps 工具管着时写“手动改的会被改回去”，Helm 装的写“之后的 helm upgrade 会盖掉 AirCreach 的改动”；期望与实际多一行副本数（DaemonSet 没有）。动作能不能点同样只看能力描述符：启动在副本数为 0 时、停止与重启在有副本时；有 HPA 的和 DaemonSet 不能启动、停止或缩放（原因是后端那句），没有重载与开机启动。资源：kube 只有 `cpu_rate`（纳核），systemd 与 Docker 只有 `cpu_ns`，趋势取有效的那个，-1 当没有数据（kube 的进程数、IO、网络也是 -1，不画）。
- 扩展动作（S5、S6，头部操作按钮下一行“容器操作”或“工作负载操作”，按运行时分组）：契约的 `extensions` 声明运行时专有操作（运行时、名字、读写、危险级别、撤销方式、是否换掉对象），`capabilities.ext` 按名字给每个现在能不能做（和原因）。页面列出本运行时、服务作用域、写的扩展里 `capabilities.ext` 有的：Docker 是暂停、恢复、发信号终止、清空日志、重建、删除容器、彻底删除，Kubernetes 是调整副本数（`scale`，必填整数，契约 `min` 1、`max` 1000，缩到 0 请用“停止”；初始值取服务现在的副本数）和回滚修订（`rollout.undo`，只限 Deployment，必填整数；契约 `from` 指向扩展读 `history` 的 `revisions[].revision`，对话框打开时读一次，读到就是下拉，读不到退回数字框；权限快照给的档位是长按）；可撤销的在前，不可撤销的隔开放后面，管理员专属的（`purge`）红色。能不能点同生命周期按钮：`capabilities.ext[名字]`（不能时写后端原因，登记的服务一律不可）加权限快照，确认档位来自快照里 `service.ext.docker.<名字>` 的档位（普通写点击确认，purge 管理员按住）；不另做约束层。有参数的先在对话框里填，对话框里的确认按钮就是那个按钮。表单完全由契约 `extensions[].params` 生成（B-1 起，前端不再认扩展名）：`string` / `secret_ref` 是等宽文本框（secret_ref 只填引用名，不是密钥本身）、`bool` 是开关、`int` 是数字框（`min` / `max`；带 `from` 的从那个扩展读的列表里选）、`enum` 是下拉（`values`）；`default` 作初始值，没有默认时取服务原生字段里同名的现值（如 `replicas`）；必填的空着不能提交（编辑过才提示“必填”），非必填的留空或等于默认值就不带，必填的总是带；整数要在 `min` 到 `max` 之间，enum 要在 `values` 里。动作名、确认问题、完成提示在文案表里有就用，没有就用后端的名字。没有参数的扩展点一下就做。做错了（后端拒绝）显示在对话框里。做完重读服务。
- 运行时面板（S5，`/services/$name/x/$panel`）：`capabilities.panels` 列出服务现在有的面板 id，契约的 `panels` 声明每个面板的标题键、种类和填充它的扩展读；前端只认种类（table、kv、logs），不认运行时，别的种类（或前端没有结果整理函数的读）不出现。表格列与键值的名字是 `panel.<面板 id>.col.<列>` / `panel.<面板 id>.<键>` 的文案，后端自带的表头原样显示；布尔写“是/否”，时间按用户的语言写本地时间。Kubernetes 有“Pod”（`kube.pods`：名字、相位、就绪、重启、在等、节点、IP、启动于）、“关联对象”（`kube.related`：Service、Ingress、ConfigMap、Secret，只列名字和一句说明，不含内容）、“自动伸缩”（`kube.hpa`，键值：名字、最少/最多/当前/期望副本；没有 HPA 时不能读，写后端原因）和“修订历史”（`kube.history`，修订号、镜像、创建时间、当前），都每 5 秒重读。Docker 有“进程”（`docker.top`，表格，每 5 秒重读）和“日志导出”（`docker.logs`，整段文本，手动刷新，后端截断时写明）；填充它的读现在不能做时（`capabilities.ext`）写后端原因。systemd 的 Unit 标签（上面）是前端自己的页，不是声明的面板。
- 运行时事件（B-1，9584c31）：服务页订阅 `GET /api/events`（SSE，见平台文档），`service.*` 事件（`service.phase_changed` 的 data 是 `{phase, previous}`，subject 是服务名）一到就重读列表，打开着的详情只在 subject 是它自己时重读；250 毫秒内连发的合并成一次。断线重连成功后再读一次（可能漏了超过补发上限的事件）。列表与详情的 5 秒轮询仍在，作为事件之外的兜底；资源标签的 2 秒采样不变。断线时标题下出现一行小字“实时更新已中断，正在重连…”，连着时不显示。
- 新建服务（`/services/new`，对话框，头部“新建服务”按钮，`service.create`，点击确认）：默认“从模板开始”（`service.template.list`：nginx、redis、registry），选中后改服务名、主机端口（主机地址按模板，redis、registry 只绑 127.0.0.1）和挂载来源，其余照模板契约（决定 58）；“自定义 systemd 服务”是服务名（格式、保留名、重名与收养向导一致）、服务目录（受管服务根：管理员读得到 `service.discovery.config.get` 的根列表，默认选中其中 `default` 为真的那个；其他人只读显示“默认根”、契约不带 home，由后端放进默认根（前端不认任何固定根名）；模板不带 home 时同样跟着默认根；按根的布局填分组 `{group}` 一层或两层，下面预览 `<根路径>/<分组>/<名字>`）、说明、启动命令（按空白与引号拆成 argv，第一个词必须是绝对路径）、端口（逗号或空格分隔），成功后服务是“未安装”，要装还得用 CLI（网页的安装还没做）。后端的拒绝（重名、参数不合法……）显示在对话框里，带错误码和请求 ID。成功后跳到新服务的详情。
- 网关没有自己的 unit，不出现在服务列表里，状态只在“网关和站点”页显示。
- compose 项目（S7）：成员事实、“项目成员”面板、合并日志按成员上色；整组启动 / 停止 / 重启走生命周期 op，“重建全部成员”是 `compose.rebuild`（后端的作业回执）；“文件”标签见决定 55，登记的项目与 Podman 上的项目只读。
- 单个容器（S7）：概况镜像旁“检查更新”（决定 57）；“备份”标签（决定 56）；“终端”标签（只对能 `exec` 的人出现，决定 52、59）：选 shell（/bin/sh、/bin/bash、/bin/ash）和可选的用户，窗口右上“全屏”可放大到整个视口（决定 66），里面 vim、top、htop、less 这类全屏程序能正常显示和操作（决定 64、65），连接走会话通道（platform.md），容器没在跑时按钮写后端原因。
- 还没做：Kubernetes 的运行时页与运行时作用域扩展（如有）；`service.export`、自定义 Docker 服务的契约表单（镜像、挂载等，模板之外）与安装；内置服务（控制服务自己，`service.builtin.list`，重启要“先回执再重启”并提示会打断所有站点的在途连接）、卸载（`service.uninstall`）、事件与审计标签、服务设置标签。

### 运行时

`/runtimes/$kind`（系统 → 运行时）。数据来自后端 S7（ce80ef7、367e428、8278f5f、aacef1d、48c636f）的 `runtime.list`、`runtime.start` 与 `runtime.ext.docker.*`。实现位置：`src/modules/runtimes/`。

- 运行时状态卡：四态、版本、端点、实际引擎（`flavor`）、停着时给管理员“启动”；没装时给安装文档。
- 磁盘占用：`docker.disk`（镜像、容器、卷、构建缓存的大小与可回收部分，比例条）。
- 引擎配置（决定 53）：只对能 `engine.set` 的人出现；Podman 不读，写后端原因。
- 运行时扩展（决定 51）：按镜像、网络、卷分组，动作与参数照契约；删镜像是管理员才有的 critical 操作（决定 52）。
- 网络与卷清单（决定 68，管理员）：读 `runtime.docker.inventory`，每项带驱动、创建时间、标签和正在用它的容器；删除网络、卷只能从清单里选，被容器用着的和引擎自带的网络不能删，卷的删除是 critical。
- Podman（决定 54）：页上列出不提供的功能与后端原因。

### 网关和站点
- 网关是控制服务的子进程（Caddy，在 Landlock 沙箱里运行），没有自己的 unit、账号和组；80/443 由 airctl-http.socket / airctl-https.socket 交给控制服务，再原样传给子进程。页面不提供安装、重启、卸载网关的操作。
- 网关状态（`gateway.status` 返回 `GatewayStatusResult`，所有登录账号可读；控制服务没有配置网关时是 AIR-UNSUPPORTED，页面写明“没有配置网关”）：进程相位（starting / running / backoff / stopped）、代次（generation，控制服务每启动一次网关程序加一，升级交接后也加一）、PID、启动时间（Unix 秒）、连续重启次数、下次重试时间（只在 backoff）、最近一次退出原因、沙箱（空串 = 内核没有 Landlock，网关不启动；否则 `landlock ABI N`，N 低于 4 时提示挡不住 TCP bind）、已存站点数，以及上次通过健康检查的配置里每张证书的落位（证书名、落位目录、叶子指纹、前一次的落位）。状态卡每 10 秒重读一次（标签页在后台时不读）。崩溃后按退避自动重启（1 秒起翻倍，封顶 5 分钟，永不放弃），页面显示下次重试时间；沙箱不可用时网关不启动，页面写明内核原因。
- 站点（`gateway.site.list` 所有登录账号可读；`gateway.site.set` 管理员、点击确认；`gateway.site.delete`、`gateway.apply` 管理员、按住确认，档位都来自权限快照）：一个站点是站点名 + 域名（1–16 个，可用 `*.example.com`）+ 证书名（空 = 还没有证书，只响应 80 端口上的 ACME 验证）+ 路由（路径前缀 → 上游，上游是 `console`、`unix:/绝对路径` 或回环 `host:port`）。没有单独的 show op，详情读 `site.list`。表单的即时校验与后端 domain/gateway 的规则一致，最终以服务端结果为准；`site.set` 要求引用的证书存在。站点改动只写 ctl.db，`gateway.apply` 才加载到网关并做健康检查；网关子进程不在运行时 apply 被拒绝，原因写进程相位。
- 升级：替换网关程序文件即可，不需要按钮（零停机）。控制服务每 10 秒查看程序文件（inode、大小、修改时间），连续两次看到同一个新文件才交接：新一代在旧一代旁边就绪，按已生效的配置加载并通过健康检查后接手，旧一代在宽限期（控制服务配置 `gateway.grace_seconds`，默认 30，1–300）内收尾；没接上就停掉新一代、旧一代继续服务、通知管理员，同一个文件不再重试，换文件才再试。页面的“升级网关”卡写明这些。
- 事件：后端发 `gateway.process_started`、`gateway.process_exited`、`gateway.process_failed`、`gateway.upgraded`、`gateway.upgrade_failed`、`gateway.applied`、`gateway.load_failed`、`gateway.rolled_back`、`gateway.rollback_failed`、`gateway.placement_failed`、`gateway.placement_recovered`，但 `system.events` 是流式 op，网页的 `/api/op/` 入口不提供流式 op（返回 404），网页读不到事件流。网页看到它们的途径只有两条：状态卡每 10 秒重读，代次和相位的变化就是进程与升级事件的结果；会通知管理员的事件进收件箱，通知的 topic 就是事件名：`gateway.upgraded`（info，升级成功）、`gateway.upgrade_failed`、`gateway.process_exited`、`gateway.process_failed`、`gateway.placement_failed`、`gateway.load_failed`、`gateway.rolled_back`（warning）、`gateway.rollback_failed`（后端 044f1de 起升级成功也发通知，去重键是 topic，同一类合并成一条并累计次数，所以连续升级看到的是“×次数”和最近一次的代次）；`process_started`、`applied`、`placement_recovered` 只有事件、没有通知。
- 不做配置预览：后端没有只读的渲染 op。

### 证书
- 清单（`cert.list`，所有登录账号可读）：四格统计（总数、30 天内、7 天内或已过期、已过期），未来 90 天到期时间线（7 / 14 / 30 天三档底色；节点是进详情的链接，超出 90 天的收在右端、过期的收在左端），表格按到期时间升序，列有名字、密钥算法（`kind`：ECDSA P-256 / P-384 / P-521、RSA <位数>、Ed25519，认不得的原样显示，`unknown` 写“未知”）、域名、签发者、到期时间、来源，用户设置 `cert.columns` 决定显示哪些、什么顺序；过滤 `?kind` `?expiring` `?q` 都在客户端做（后端只给全量）。“剩 N 天”不足一天按一天算，与“已过期”的分界是到期时刻本身。
- 详情 `/certificates/$name`（`cert.show`）在详情面板：域名、密钥算法、签发者、生效与到期、SHA-256 指纹、证书链张数与 PEM（可复制）、相关审计链接；删除（`cert.delete`）的确认档按后端 Spec.Confirm。
- 申请（`cert.acme`）：对话框填名字与域名（逗号或空格分隔，去重转小写）；私钥由主机代理生成，网页只拿到公开记录；签发后直接进新证书详情。
- 导入（`cert.import`）不在网页做：要上传私钥 PEM，与“私钥不经过网页”冲突，走 CLI。
- 内部通道 CA 与通道证书（`?view=channel`，`cert.channel.list`，admin-only；非管理员的分区写明原因，不去读）：
  - 内部通道 CA 卡：主机代理自己的 CA，后端没有单独的 op；CA 证书是每张内部通道证书 PEM（`certificate` 字段：证书在前、CA 在后）里的第二张，页面显示它的 SHA-256 指纹（浏览器里算）并可复制 PEM。
  - 控制服务的内部通道证书表（`ChannelCert`：`channel`、`generation`、`serial` 小写十六进制、`not_after`、`revoked_at`、`fingerprint`、`certificate`；后端按签发先后给，页面新的在前）：代次、序列号、到期、指纹、状态（当前 = 最新一张没吊销的；已换代；已吊销并写吊销时间；已过期）。web.channel 不是 tcp 时没有内部通道证书，表格写明。
  - 吊销（`cert.channel.revoke` `{channel: ChannelCTL /* "ctl" */, serial, reason}` → `{op_id, revoked, current}`，admin-only，确认档由后端声明，现为按住）：对话框显示序列号、指纹、到期，理由必填（1–200 字符、无控制字符，前端即时提示，最终以服务端为准）。吊销与换发是同一个计划步骤：主机代理立刻签发下一代，控制服务下次连接用新证书，仍用旧证书的连接在下一帧被断开；序列号已不是当前那张返回 AIR-CONFLICT；成功后所有管理员收到通知（topic `cert.channel_revoked`），表格重读出现新一代。
  - 远程命令行入口的服务端证书（link `remote`）不吊销（客户端不查服务端证书吊销，它只活 24 小时），`cert.channel.list` 也不返回它。
  - 远程命令行客户端证书（link `remote/<名字>`，同一个 CA 签发）属于身份，放在 `/identity/credentials?kind=remote`：`cert.remote_cli.list` 返回同样的 `ChannelCert`，名字取 `channel` 去掉 `remote/`，一个名字可有多代（行键用序列号，详情取当前那张）；`cert.remote_cli.revoke` `{name, reason}` 同样要理由、按住确认。

### 身份和角色
- 四个分区各是独立地址（`/identity` 重定向到账号）：账号、角色、凭据与集成，共用一个页框和分区导航；详情都进详情面板。全部 admin-only。
- 账号（`identity.account.list`，`?q &role`）：名字与备注、角色（多个取并集）、绑定的本机账号与 uid、两步验证、状态（停用 > 登录锁定 > 未设密码 > 正常）、创建时间。新建（`identity.account.create`：名字、角色多选、可选本机账号与备注；密码只能用 CLI 设，不经过网页）。详情 `/identity/accounts/$account`：字段、逐个移除角色、添加角色、启用 / 停用、删除、本账号审计链接；确认档全部按后端 Spec.Confirm。后端没有单账号 show，详情取列表里的那一条。
- 角色（`access.show`）：admin 锁定（没有版本、不能编辑）、member 内置有预置模板、其余自定义。详情 `/identity/roles/$role?version&diff`（`access.role.show` + `access.role.history`）：生效版本、来源（预置模板 / 编辑 / 重置 / 回滚）、规则摘要；`?version` 查看任一版本，`?diff=<版本号>|template` 与另一版本或预置模板比较（整条规则增减 + 操作名增减，规则按后端规范形式比较）；版本历史列表。回滚（`access.role.rollback`）与重置（`access.role.reset`，只有带预置模板的角色）都带 expect_version。
- 预置模板不另造数据：取历史里最近一次“预置模板”或“重置”写入的版本；当前版本记录的模板摘要与它不同，说明之后模板又变了（新模板只有重置后才会进历史），显示“预置模板已更新”。
- 编辑规则、新建 / 删除自定义角色暂不在网页做（规则编辑器单独设计），先用 CLI，页面上写明。
- 登录会话（后端 A-1，d01e929）：`identity.session.list` `{account?}` → `{sessions:[{id, account, via, created_at, last_seen_at, expires_at, current}]}`，新的在前，`account` 空是自己的、看别人的要 admin，结果里没有令牌；`identity.session.revoke` `{id}`（自己的或 admin，点击确认；不存在 → AIR-NOT-FOUND）结束一个会话，它的令牌从下一个请求起被拒。同一件事只在一处做：自己的会话只在设置页“我的登录会话”（`/settings/sessions`，见设置一节）；管理别人的会话只在身份页的账号详情里（“登录会话”一节，列这个账号的会话、可结束）。账号详情打开的是自己的账号时不列会话，只给一条去设置页的链接。身份页没有单独的会话分区，也没有 `?account=` 参数。列表组件 `SessionList`（`src/session/`）两处共用：入口、当前会话标记、登录 / 最近活动（后端至多每 60 秒更新）/ 到期时间、“结束会话”；结束当前会话的确认问题写明会立刻退出登录。按账号全部结束（B-1，`identity.session.revoke_all` `{account}`，admin-only，长按确认）：账号详情“登录会话”一节有会话时给“结束全部会话”，成功后重读列表；打开的是自己的账号时不给（自己的在设置页管，那里可以逐个结束）。
- 凭据与集成（`?kind=client|key|remote`，默认 client）：OIDC 客户端（`identity.oidc.client.list`；删除）、签名密钥（`identity.oidc.key.list`；按算法轮换）、远程命令行客户端证书（`cert.remote_cli.list`；吊销要填理由，`cert.remote_cli.revoke` `{name, reason}`）。详情 `/identity/credentials/$kind/$id`，路径里的类别与 `?kind` 保持一致。新建客户端（密钥只显示一次）与签发远程证书（私钥在使用者本机）走 CLI。轮换宽限期设置在 `/system`。
- 默认角色升级提示：横幅（角色页顶部）与收件箱提醒共用 `TemplateNotice`，内容来自 `access.template.show`（admin-only，读：`{digest, version, current_version, added, dropped, state, decided_by?, decided_at?}`，`state` 为 `pending` 才显示，`dismissed` / `adopted` 都没有提示）与 `access.template.dismiss` `{digest}`（admin-only，写，点击确认；摘要已变或已决定返回 AIR-CONFLICT）。提示卡写明当前仍生效的版本、重置会加入和去掉的操作与新模板摘要；没有权限的账号不拉取。收件箱里的“查看差异”链接到 `/identity/roles/member?diff=template`；采纳仍是 `access.role.reset`（后端在同一事务里把提示置为 `adopted`），页面不另设采纳按钮。

### 审计
- 两层，用分段导航切换（`?layer=exec`）：授权审计（`audit.authz.list`，控制服务的决定链，意图与结果按 request_id 配成一行）与执行审计（`audit.exec.list`，主机代理实际执行的记录）。
- 日志表：时间、账号、入口（网页 / 插件 / 命令行 / 远程命令行 / OIDC / 系统）、操作、对象（`kind:name`，无名对象只有 kind，没有对象写破折号）、结果（成功 / 拒绝 / 失败 / 预演 / 无结果）、请求 ID；被拒绝的行标红。两层都有这些列（执行层从 B-1 起也带入口和对象）。显示哪些列、什么顺序由用户设置 `audit.columns` 决定。
- 过滤和翻页都在服务端（A-1，d01e929）：地址里的账号（`account`）、操作（`op`，以 `.` 结尾按前缀）、结果（`outcome`，决定或结果都匹配）、时间范围（`since` / `until`）原样交给 `audit.authz.list` / `audit.exec.list`，每页 `limit` 条（100 / 200 / 500，后端上限 500）；返回 `{records, next_cursor?}`，新的在前，“加载更多”带上 `next_cursor` 读下一页，游标只对同一组条件有效，所以换条件从第一页重读（`usePagedResource`）。时间范围默认取设置 `audit.default_range`（1h / 24h / 7d / 30d），也可选“全部”或自定日期。授权层一页按“记录”计，一次请求的意图与结果两条记录可能被分在相邻两页，先读到的页里它只有一段（没有结果的显示“无结果”）。B-1（9584c31）起另有对象（`target`，精确）、入口（`via`，`web` 也匹配 `web:<插件>`，下拉给 网页 / 命令行 / 远程命令行 / OIDC / 系统，地址里别的取值原样保留）、请求 ID（`request_id`，一次请求的两条记录）三个过滤，游标绑定全部过滤条件；没有关键词搜索。
- 哈希链：页头显示服务端整链校验（`audit.authz.verify` / `audit.exec.verify`：条数、是否完整、断点序号、链头），可以重新校验。
- 详情（`/audit/$layer/$seq`，进详情面板）：请求的两段（意图 → 结果，可互相跳转）、裁决、规则（可读名：内置 / 角色 member 第 3 版 / 内部，原始编号 `role/member@3` 在悬停提示）、理由（按 `reason_code` 取契约文本）与细节（`detail`，后端英文原文）、持有的角色版本、授权修订号、结果与错误码、对应的执行审计条目、对象、请求摘要（执行层另有入口和代办账号 `delegate`）；哈希链上一条 → 本条 → 下一条（只检查已读到的相邻记录；没读到的写“上一条没有读到”）；地址里的条目不在已读页里时，详情接着翻页直到读到或翻完；“按现在的规则重新判定”调 `access.explain`（主体是该账号；审计记录不含资源名）。
- 敏感操作的详情（决定 70）：显示“已保存的请求”，即同一请求意图记录里保存的脱敏投影；结果记录上的 body 不当成请求显示。敏感字段不写入审计，详情里不提供查看入口。
- 所有页面的“查看审计”入口都跳到这里并带上过滤条件：账号用 `account=`，站点和证书按对象精确过滤（`target=site:<名>`、`target=cert:<名>`），角色用 `op=access.role.`。

### 通知
- 收件箱（`notify.list/count/read/unread/read_all`）：标题、严重程度（info / warning / error）、主题、对象、次数、最近时间；未读数显示在顶栏。标题与正文是后端文案键 `{key, args}`，按契约 messages 渲染成当前语言；参数带类型（契约 `messages[].params[].kind`）：`time`（UTC 的 RFC3339）按用户的时区与时间格式显示，`duration`（整数秒）按语言显示成时长，`text` 原样代入；主题按类别显示（权限、证书、控制服务、网关、操作日志、监视、机密、服务），原始 topic 在悬停提示。
- 默认角色升级提醒：后端启动时发现 member 的预置模板变了，就给管理员发一条去重通知（topic `access.template_changed`，对象 `member`，去重键 `access.template.member:<摘要>`，正文写重置会加入和去掉的操作）并写事件 `access.template_changed`；管理员忽略或采纳后后端结束这条通知，它不再出现在列表和未读数里（通知的 `resolved_at` 不随 `notify.list` 下发，网页靠重读列表看到它消失）。它和身份和角色页的横幅读同一个后端状态，在任一处确认或忽略后两处同时消失，前端不另存已读标记。
- 后端只有站内收件箱（邮件只是通道槽，启用即拒绝启动；不做告警与外发），所以没有渠道、订阅规则和测试发送。

### 发现
- `/services/discovery`（`?view=items &state=all &severity &kind &category &q`）：服务域下的平台级发现与监控（发现与服务根解耦：服务根只用来归属，不限定发现的范围）。五个视图：行为发现、目录归属、Docker 发现、告警（`?view=alerts`）、服务根。四格统计（未解决的警告 / 提示、受管目录 / 未登记目录）与上次扫描信息（模式 full / incremental / scoped）。
- 行为发现视图（`service.monitor.findings`）：默认只看未解决（`?state=all` 才带已解决）；按严重程度、类别与关键字过滤。
- 目录归属视图（`service.discovery.items` → `{roots, items, objects}`）：按分类（受管 service / 关联 explained / 未登记 unregistered / 分组 group / 忽略 ignored，带数量与说明）和服务根过滤；每条写路径、根与分组、归属规则（R1 忽略、R2 服务目录、R3 声明覆盖、R4 对象锚定、R5 无人登记……）、归属的服务（几个服务共同覆盖时全列，写“N 个服务共同覆盖”）或锚定它的对象；下方“运行时对象”表列 compose 项目与容器及认领它的服务——一个项目连同成员容器只算一个对象，被对象锚定的目录不再重复报告（去重说明写在分类说明里）。
- 页头“立即扫描”（`service.monitor.scan`，空参数 = 受管根）；发现与归属视图下方“按范围扫描”：受管根（默认）、全部（`all`，完整扫描，唯一能让“不见了”关闭发现的一种）、自定义（`roots` 任何模式的根、`runtimes` 只列哪些运行时的对象——取自契约的运行时描述表 `runtimes`、`path` 只扫一条绝对路径所在的线；什么都不选等于受管根）。路径观察（`service.monitor.observe`）、检查单个服务（`service.monitor.check`，带 `window_seconds`）。
- 告警视图（`service.monitor.alerts`，管理员）：此刻越线的告警规则——服务（链到它的资源页）、指标、规则（`cpu > 0.9 for 300s`，与后端写法一致）、判定值、开始越线的时刻；`monitor.alert` 事件一到就重读。规则写在各服务的监视配置里。
- 服务根视图（`service.discovery.config.get/set`，管理员）：每个根一张卡片：名字、模式（managed 受管：固定在 `<安装根>/<名字>`，可以建服务；watch 仅观察：任意绝对路径，只扫描）、布局（`{service}` / `{group}/{service}` / `{group}/{group}/{service}`）、默认监控、忽略模式（默认 `.*`、`README*`、`*.md`、`LICENSE*`……，最多 32 个）；内建根（全新安装建的那个）只能改默认监控与忽略模式、不能移除；默认根（`default`，恰好一个，必须受管，契约不写 home 的服务落在这里）带“默认”标记，任何受管根可以“设为默认”，默认根不能移除、不能改成观察根（要先把别的根设为默认）；前端先校验名字、重名、路径、重叠、状态目录、默认根与数量（最多 32 个根），后端为准。
- Docker 发现视图：模式（`discovery.docker.mode` auto / suggest / off，选中后“应用模式”经 `setting.system.set`）、更多设置入口（系统设置的运维分类）、立即发现（`service.discovery.run`，结果写登记 / 刷新 / 回收 / 待处理 / 跳过与错误）；对象表（`service.discovery.pending`）：对象键、登记源（`source`，如 docker）、镜像或成员、所在服务根（`roots`，锚点所在的根，只用来定位；不在任何根里的照样列出）、处理结果（待处理 / 不能登记 / 已登记 / 已忽略，消失的写“对象已消失”与消失时间）、服务、原因；未登记的给“收编”、自动登记的给“接管”（都去收养向导，名字取发现的服务名），“忽略 / 取消忽略”走 `service.discovery.ignore`（`compose/<项目>`、`container/<名字>`）。
- 资源指标在服务详情的「资源」标签：上面是实时 `service.stats`；服务开启指标采集（`monitor.collect.enabled`）后，经统一查询层 `service.monitor.query` 按时间范围（1h / 6h / 24h / 7d，步长让每条曲线 120–170 个点）读采集的时序——gauge 用 `avg`、counter 用 `rate`（一次查询一种折叠，所以拆成至多两条），指标与单位来自采集目录 `service.monitor.catalog`；cores 写成占一个核的百分比，字节计数器写成每秒，次数计数器写成每分钟；并列出这个服务正在触发的告警。不是管理员时写明只有管理员能读。
- 服务概况的监视配置（`service.update` 只改 `monitor`）：行为监控开关、路径、外部依赖；指标采集（开关、间隔秒、保留天数、指标——0 / 空 / 不选 = 系统默认，默认值与上下限来自采集目录，即设置 `monitor.collect.*`）；阈值告警规则（指标、`>` / `<`、阈值按指标原单位、持续秒数；counter 比的是窗口内增量；最多 `limits.max_alerts` 条）。读不到采集目录的人能开关采集、改间隔与保留，指标与规则只读。
- 全局开关在设置目录：`monitor.enabled`、`monitor.resolve_after_complete_scans`、`monitor.resolved_retain_days`、`monitor.repeat_after_hours`。

### 设置
- “我的登录会话”（`/settings/sessions`）：所有账号都能进，只列、只结束自己的会话（`identity.session.list` 不带 `account`）。它不是配置项，由设置模块经 `SettingsPanel` 的 `pages` 交给面板，面板只负责把它放进“个人”组的导航和页框，仍然不认识业务模块。
- 路由 `/settings/$category`，结构、取值顺序、缓存同步、锁定呈现与完整键名表见 platform.md 第 6 节（定稿来源：服务抽象计划 §5.6.2）。面板只读“目录 + 提示”，不认识具体模块。
- 左侧类别分“个人”（外观、语言与时间、确认与交互、通知、列表与日志、布局、插件）与“系统”（登录与令牌、调和与证书、插件）两组；非管理员的“系统”类别禁用、不可点击，悬停显示所需权限。
- 每项一行：标题、说明、控件、默认值、来源（管理员锁定 / 用户值 / 默认值）、“恢复默认”；account 项立即保存（自助操作，不弹确认），system 项与策略按住确认。
- 插件类别（后端目录里的 `plugin.*` 项；网页没有插件页，这些项只在设置里出现）：个人项 plugin.risk_detail、plugin.notify_events；系统项 plugin.allow_forms、plugin.allow_popups、plugin.allow_external_origins、plugin.allow_inspector、plugin.rules。四个全局开关是 Public，在“个人 → 插件”底部只读显示。
- 不可读模块的显示方式是固定设计，不在这里出现。


### 节点（`/nodes`）

多机名录与 Hub 控制面（`node.*`）。侧栏在「运行」组，与服务并列。

- 分区（TabLinks）：名录 · 令牌 · 同步 · 恢复 · 加入 Hub。
- `/nodes`：Hub 状态条（启停、CA 指纹、心跳/离线）+ 节点表；`offline` / `inventory_stale` 标明快照可能过期。
- `/nodes/$id`：详情、库存、Desired 提交/查看、改名/标签、离开/吊销。对离线节点提交 Desired 按后端错误展示。
- `/nodes/tokens`：令牌列表（无密钥）；创建结果对话框**只展示一次**明文，不写 localStorage。
- `/nodes/sync`、`/nodes/sync/$id`：同步任务；成功仅当各目标 `applied`（不把 Hub 记账当成功）。
- `/nodes/restore`、`/nodes/restore/$id`：异地恢复（remaps 必填）；目标 staged 后，本机即目标则 `service.restore` 确认（成功后服务保持停止），否则展示在目标确认的说明。
- `/nodes/enroll`：本机加入 Hub（`ca_fingerprint` 必填）。

### 系统信息
- `/system`（只读）：主机代理（受管根目录、socket、单元目录、控制服务单元与委托账号）、控制服务（网页只读模式、会话时长、通道、OIDC 签发者、远程命令行入口；没有 web 段时写明未启用）、内部通道证书代次（`channels`：通道名与当前代次）。
- 数据来自 `system.config.show`（admin-only，读，不含密钥材料；内部通道证书本身在证书页的“内部通道 CA 与通道证书”）。运行时能改的设置（登录失败锁定、锁定时长、OIDC 密钥轮换宽限、调和兜底间隔、证书到期提醒天数）是 `setting.*` 的 system 项，不在这页列出，页尾只给到设置面板的链接；本页没有写入口。后端没有版本号字段，所以不显示版本。

### 插件
- 网页不做插件管理和插件页：后端没有实现 `plugin.*` op，也不在当前计划里（决定 48）。审计里来自插件的入口（`web:plugin:<id>`）照常显示为“插件”；插件相关的系统设置项照后端目录显示在设置页。
