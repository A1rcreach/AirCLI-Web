# 页面结构与导航

实现位置：`src/routing/routes/`（文件式路由，路由结构的唯一来源）、`src/modules/<模块>/manifest.ts`（每页一个清单：导航、命令面板、面包屑的元数据）、`src/modules/registry.ts`（注册表）。
第一阶段所有业务页都是 `PlannedPage` 占位：展示本页规划的信息结构和骨架屏。

## 1. 导航与路由

- 路由用 TanStack Router 文件式路由 + 浏览器 history，路由层是独立模块 `src/routing/`，其他代码只用它的接口（platform.md 第 5 节）。新增模块 = 建模块目录 + 写 manifest + 加进注册表 + 在 `src/routing/routes/` 加路由文件；测试检查每个清单路径都在生成的路由树里。
- 模块清单声明 `requires`（读 op，个人页为 null）。没有读权限的模块在导航里始终显示，呈禁用、不可点击状态：导航项渲染为 `aria-disabled="true"` 的非链接元素，仍在焦点顺序里；悬停或聚焦时显示原因，原因同时写进 `aria-description`；命令面板里的同一模块也显示为禁用项，带同样的原因；不用锁形图标。这是固定设计，不进配置。通过直达链接进入时，页面门禁不跳转，外框照常，内容区显示“无权查看”和服务端说明。
- 分组（侧栏顺序）：

| 分组 | 页面 | 路由 | 读权限（决定导航项是否可读的 op） | 页面用到的 op |
| --- | --- | --- | --- | --- |
| 运行 | 总览 | /overview | — | `system.status`、`identity.whoami`、`notify.count`、`reconcile.status` |
| 运行 | 服务 | /services（含收养向导 /services/adopt） | `service.list` | `service.list/show/status/logs/unit`、`service.start/stop/restart/enable/disable/uninstall` |
| 接入 | 网关和站点 | /sites | `gateway.status` | `gateway.status`、`gateway.site.list/set/delete`、`gateway.apply` |
| 接入 | 证书 | /certificates | `cert.list` | `cert.list/show/import/delete/acme`、`cert.remote.list/issue/revoke` |
| 安全 | 身份和角色 | /identity | `identity.account.list` | `identity.account.*`、`policy.show`、`policy.role.*`、`policy.explain`、`identity.oidc.client.*`、`identity.oidc.key.*` |
| 安全 | 审计 | /audit | `audit.authz.list` | `audit.authz.list/verify`、`audit.exec.list/verify` |
| 观测 | 通知 | /notifications | `notify.list` | `notify.list/count/read/unread/read_all` |
| 观测 | 监控 | /monitoring | `monitor.items` | `monitor.items/findings/scan/check` |
| 系统 | 运行时 | /runtimes（→ /runtimes/systemd）、/runtimes/$kind | 随后端 S1 定 | 运行时状态（四态）与引导、`runtime.start` |
| 系统 | 插件 | /plugins（详情 ?plugin=&tab=） | `plugin.list` | `plugin.list/show/install/discard/disable/enable/remove`、`plugin.permission.approve/deny/revoke` |
| 系统 | 设置（个人与系统配置项） | /settings/$category | —（所有账号可进；系统类别按授权禁用） | `setting.catalog/show/set/reset`、`setting.system.show/set`、`setting.policy.set/clear` |
| 系统 | 系统信息 | /system | `system.config.show` | `system.config.show` |
| 开发 | 设计样张 | /showcase | — | — |

读权限直接用 op 名：CTL 服务按账号对该 op 的授权结论（`policy.explain`）决定导航项是否可读，前端不另起权限名。写操作的确认档（普通写 / 高危）由操作表的确认档（`Spec.Confirm`）下发，前端不写死。

### 1.1 路由树与 app-shell 区域

```text
/login                                  登录（外框之外；?redirect=）
/                                       → 重定向 /overview
/_shell                                 无路径布局：AppShell 外框只渲染一次，业务路由都在主区 Outlet 里
  /overview
  /services                             服务统一列表：systemd / Docker / K8s 一张表（?q &phase[] &runtime[] &group &sort &dir）
    /services/adopt                     收养向导（?source=unit|container|workload|process &ref &step）
    /services/$name                     详情布局：固定头部（相位、运行时标签、来源、通用操作）
      /services/$name/overview          默认标签
      /services/$name/logs              （?tail &since &instance &ts &follow &q）
      /services/$name/metrics
      /services/$name/events            事件与审计（?from &to）
      /services/$name/settings
      /services/$name/x/$panel          运行时特有标签（$panel 如 systemd.unit、docker.image、kube.pods；?instance）
  /runtimes                             → /runtimes/systemd；运行时四态与引导（不是配置项，不进 /settings）
    /runtimes/$kind                     systemd | docker | kube
  /identity                             → /identity/accounts
    /identity/accounts                  （?q &role）
      /identity/accounts/$user
    /identity/roles
      /identity/roles/$role             （?version &diff）
    /identity/sessions                  （?user）
    /identity/tokens                    OIDC 客户端、签名密钥、远程 CLI 令牌（?kind=client|key|remote）
      /identity/tokens/$kind/$id
  /audit                                （?layer=authz|exec &from &to &user &op &entry &result &q &request）
    /audit/$layer/$seq                  审计条目详情
  /certificates                         （?kind &expiring）
    /certificates/$name
  /sites                                站点与网关状态
    /sites/$name
  /notifications                        （?unread &severity）
    /notifications/$id
  /monitoring                           （?severity &service）
  /settings                             → 第一个可见类别（一般是 /settings/appearance）
    /settings/$category                 类别来自 setting.catalog（?scope=system 区分同名的系统类别）
  /system                               系统信息（只读，system.config.show）：daemon 与 CTL 的配置文件设置、链路证书代次
  /plugins                              插件清单与状态（?plugin=<id>&tab=permissions|versions|history）
    /plugins/$id/$                      插件页（沙箱 iframe；$ 为插件内部路径）
  /showcase                             设计样张（开发分组）
```

插件路由 `/plugins/$id/$` 由宿主渲染沙箱 iframe（`# 页面结构与导航

实现位置：`src/routing/routes/`（文件式路由，路由结构的唯一来源）、`src/modules/<模块>/manifest.ts`（每页一个清单：导航、命令面板、面包屑的元数据）、`src/modules/registry.ts`（注册表）。
第一阶段所有业务页都是 `PlannedPage` 占位：展示本页规划的信息结构和骨架屏。

## 1. 导航与路由

- 路由用 TanStack Router 文件式路由 + 浏览器 history，路由层是独立模块 `src/routing/`，其他代码只用它的接口（platform.md 第 5 节）。新增模块 = 建模块目录 + 写 manifest + 加进注册表 + 在 `src/routing/routes/` 加路由文件；测试检查每个清单路径都在生成的路由树里。
- 模块清单声明 `requires`（读 op，个人页为 null）。没有读权限的模块在导航里始终显示，呈禁用、不可点击状态：导航项渲染为 `aria-disabled="true"` 的非链接元素，仍在焦点顺序里；悬停或聚焦时显示原因，原因同时写进 `aria-description`；命令面板里的同一模块也显示为禁用项，带同样的原因；不用锁形图标。这是固定设计，不进配置。通过直达链接进入时，页面门禁不跳转，外框照常，内容区显示“无权查看”和服务端说明。
- 分组（侧栏顺序）：

| 分组 | 页面 | 路由 | 读权限（决定导航项是否可读的 op） | 页面用到的 op |
| --- | --- | --- | --- | --- |
| 运行 | 总览 | /overview | — | `system.status`、`identity.whoami`、`notify.count`、`reconcile.status` |
| 运行 | 服务 | /services（含收养向导 /services/adopt） | `service.list` | `service.list/show/status/logs/unit`、`service.start/stop/restart/enable/disable/uninstall` |
| 接入 | 网关和站点 | /sites | `gateway.status` | `gateway.status`、`gateway.site.list/set/delete`、`gateway.apply` |
| 接入 | 证书 | /certificates | `cert.list` | `cert.list/show/import/delete/acme`、`cert.remote.list/issue/revoke` |
| 安全 | 身份和角色 | /identity | `identity.account.list` | `identity.account.*`、`policy.show`、`policy.role.*`、`policy.explain`、`identity.oidc.client.*`、`identity.oidc.key.*` |
| 安全 | 审计 | /audit | `audit.authz.list` | `audit.authz.list/verify`、`audit.exec.list/verify` |
| 观测 | 通知 | /notifications | `notify.list` | `notify.list/count/read/unread/read_all` |
| 观测 | 监控 | /monitoring | `monitor.items` | `monitor.items/findings/scan/check` |
| 系统 | 运行时 | /runtimes（→ /runtimes/systemd）、/runtimes/$kind | 随后端 S1 定 | 运行时状态（四态）与引导、`runtime.start` |
| 系统 | 插件 | /plugins（详情 ?plugin=&tab=） | `plugin.list` | `plugin.list/show/install/discard/disable/enable/remove`、`plugin.permission.approve/deny/revoke` |
| 系统 | 设置（个人与系统配置项） | /settings/$category | —（所有账号可进；系统类别按授权禁用） | `setting.catalog/show/set/reset`、`setting.system.show/set`、`setting.policy.set/clear` |
| 系统 | 系统信息 | /system | `system.config.show` | `system.config.show` |
| 开发 | 设计样张 | /showcase | — | — |

读权限直接用 op 名：CTL 服务按账号对该 op 的授权结论（`policy.explain`）决定导航项是否可读，前端不另起权限名。写操作的确认档（普通写 / 高危）由操作表的确认档（`Spec.Confirm`）下发，前端不写死。

### 1.1 路由树与 app-shell 区域

```text
/login                                  登录（外框之外；?redirect=）
/                                       → 重定向 /overview
/_shell                                 无路径布局：AppShell 外框只渲染一次，业务路由都在主区 Outlet 里
  /overview
  /services                             服务统一列表：systemd / Docker / K8s 一张表（?q &phase[] &runtime[] &group &sort &dir）
    /services/adopt                     收养向导（?source=unit|container|workload|process &ref &step）
    /services/$name                     详情布局：固定头部（相位、运行时标签、来源、通用操作）
      /services/$name/overview          默认标签
      /services/$name/logs              （?tail &since &instance &ts &follow &q）
      /services/$name/metrics
      /services/$name/events            事件与审计（?from &to）
      /services/$name/settings
      /services/$name/x/$panel          运行时特有标签（$panel 如 systemd.unit、docker.image、kube.pods；?instance）
  /runtimes                             → /runtimes/systemd；运行时四态与引导（不是配置项，不进 /settings）
    /runtimes/$kind                     systemd | docker | kube
  /identity                             → /identity/accounts
    /identity/accounts                  （?q &role）
      /identity/accounts/$user
    /identity/roles
      /identity/roles/$role             （?version &diff）
    /identity/sessions                  （?user）
    /identity/tokens                    OIDC 客户端、签名密钥、远程 CLI 令牌（?kind=client|key|remote）
      /identity/tokens/$kind/$id
  /audit                                （?layer=authz|exec &from &to &user &op &entry &result &q &request）
    /audit/$layer/$seq                  审计条目详情
  /certificates                         （?kind &expiring）
    /certificates/$name
  /sites                                站点与网关状态
    /sites/$name
  /notifications                        （?unread &severity）
    /notifications/$id
  /monitoring                           （?severity &service）
  /settings                             → 第一个可见类别（一般是 /settings/appearance）
    /settings/$category                 类别来自 setting.catalog（?scope=system 区分同名的系统类别）
  /system                               系统信息（只读，system.config.show）：daemon 与 CTL 的配置文件设置、链路证书代次
  /plugins                              插件清单与状态（?plugin=<id>&tab=permissions|versions|history）
    /plugins/$id/$                      插件页（沙箱 iframe；$ 为插件内部路径）
  /showcase                             设计样张（开发分组）
```

插件路由 `/plugins/$id/$`  是插件内部路径；插件未启用或被停用时显示原因说明，不渲染 iframe）。插件管理在 `/plugins`：列表显示状态、版本、待批准徽标和受限原因（管理员全局禁止、封禁规则、完整性失败）；选中一行在右侧分栏（宽度不足进详情面板）显示详情，用搜索参数 `?plugin=<id>&tab=permissions|versions|history`，不新增路由。详情分“权限”（每项的决定、决定人和时间、是否生效及原因，可批准、拒绝、撤销）、“版本”（当前、待批准、上一版本，回滚）、“历史”（按插件过滤的审计）三个标签，头部放停用 / 启用、撤销全部权限、卸载。安装和升级对话框分“新增（需要你决定）”“将收回”“不变（已折叠）”三组，逐项显示宿主生成的风险说明和单独标出的开发者说明，没有默认勾选；高风险项始终完整展开，不受个人偏好 plugin.risk_detail 影响；首次出现的签名者在同一对话框里标出。

| app-shell 区域 | 对应的路由形态 | 例子 |
| --- | --- | --- |
| 侧栏导航 | 一级路由，一项对应一个 `/_shell` 下的一级路径 | `/services`、`/runtimes`、`/identity`、`/audit` |
| 主区列表 | 列表路由；筛选、排序、分组、搜索都在 URL 搜索参数里，刷新和分享链接都能还原 | `/services?runtime=docker&phase=failed&group=runtime`、`/audit?layer=authz&user=zhu` |
| 详情（列表右侧分栏，宽度不足时进详情面板 Inspector） | 子路由；只是临时查看、不值得独立地址的用搜索参数 | `/services/nginx`、`/identity/roles/member?version=3`、`/audit/authz/1024` |
| 详情里的标签页 | 子路由，每个标签一个路径 | `/services/nginx/logs`、`/services/web/x/docker.image` |
| 向导、对话框 | 列表布局下的子路由，步骤在搜索参数里；后退键回上一步，关闭回列表 | `/services/adopt?source=container&ref=web&step=2` |

- 服务管理：`/services` 布局渲染两栏，左栏是列表 ScrollRegion（restorationId `services.list`），右栏是 Outlet；`$name` 布局在右栏渲染固定头部和 sticky 标签条，标签内容是独立的 ScrollRegion（`services.tab`）。宽度 < 1280 时右栏改为详情面板抽屉，路由不变。只有已安装的运行时出现在 `runtime[]` 过滤和分组里；通用标签（概览、日志、监控、事件与审计、设置）所有运行时都有，运行时特有标签排在后面，由后端描述符决定。
- 切换选中项或标签时，列表因为布局路由不重挂而保持滚动位置；标签内容区导航后回顶，后退时按历史恢复；日志区不参与自动恢复，跟随模式由日志组件自己管理。
- 运行时设置：`/runtimes` 列出全部运行时及状态；未安装的显示官方安装文档链接，不提供安装按钮；已停止的提供“启动”（按住确认）。
- 身份认证与授权：账号、角色、会话、令牌各是“列表 + 详情子路由”；角色版本和差异用 `?version`、`?diff`，回滚、重置的差异预览也由这两个参数驱动。
- 审计：`/audit` 列表的全部过滤条件在搜索参数里；条目详情 `/audit/$layer/$seq` 默认进详情面板。其他页面的“查看审计”入口就是带过滤参数的 `/audit?...` 链接。
- 深链（CLI 输出、通知、审计详情都用这些 history 路径，由 `buildHref` 生成）：`/services/<名字>`、`/services/<名字>/logs?since=<unix>&instance=<实例>`、未登记容器 `/services/adopt?source=container&ref=<容器名>`、K8s 工作负载 `/services/<名字>/x/kube.pods?instance=<pod>`、审计条目 `/audit/authz/<seq>`、按请求过滤 `/audit?request=<请求 ID>`、`/runtimes/docker`、`/certificates/<名字>`、`/sites/<名字>`、`/notifications/<id>`。

## 2. 各页信息结构

通用骨架：页头（分组小标题、页面标题、一句说明、页面级操作）→ 内容区；列表 + 详情页面用两栏 ScrollRegion，选中项的详情也可推到右侧详情面板。

### 总览
- 健康摘要：CTL 服务与守护进程连接；服务运行 / 异常数；即将到期证书；网关 generation 与子进程状态。
- 最近活动：最近 20 条审计事件（谁、哪个入口、什么操作、结果），未读通知。
- 快捷操作：按当前账号权限列出，不可用的写明原因。
- 视觉：唯一使用 hero 光晕 + 航迹线的业务页。

### 服务
- 列表：名称、类型（收编的原生服务 / 内置服务）、运行状态、开机启用、unit 来源；按状态、类型过滤。
- 详情：unit 来源（厂商原件 + `服务名.service.d/50-airctl.conf`，或带 `# airctl base unit` 标记的底座 unit）；drop-in 内容与差异；最近日志（独立滚动、等宽）。
- 内置服务：CTL 服务（`web.ctl_unit`，默认 airctl.service），重启走“先回执再重启”，界面提示控制台会短暂断开。网关（`gateway.unit`，默认 airctl-gateway.service）只在“网关和站点”页显示监管状态，不提供重启和安装操作。
- 操作：启动 / 停止 / 重启 = 普通写（点击 + 气泡）；卸载收编 = 高危（按住确认），对话框里有“按厂商配置重启一次”的勾选框，默认不勾。

### 网关和站点
- 网关状态（`gateway.status`）：供应者进程（`gateway.unit`，默认 airctl-gateway.service）对网关子进程的监管状态——generation、子进程状态、崩溃次数、退避；已生效配置；各站点证书（`certs`：证书名、指纹、到期、落位状态）。页面不提供网关重启和安装操作；`state.host` 的 `gateway_group`、`placement_root` 只在 /system 显示。
- 站点（`gateway.site.list/set/delete`）：域名、上游、引用的证书名；新增和编辑表单。站点改动只写 ctl.db，`gateway.apply` 才加载到网关（普通写）。
- 事件（经 `system.events`，均由 CTL 服务发出）：`gateway.applied`、`gateway.load_failed`、`gateway.rolled_back`、`gateway.rollback_failed`（同时有通知）、`gateway.placement_failed`、`gateway.placement_recovered`。页面按事件刷新状态，回滚失败显示通知里给出的修复命令。
- 不做配置预览：后端没有只读的渲染 op。

### 证书
- 清单：站点证书、链路 CA、双向 TLS 客户端证书；到期时间线（30 / 14 / 7 天三档颜色 + 文字）。
- 详情：主体、SAN、指纹、签发者链、用途。签发 = 普通写；吊销、轮换 CA = 高危。

### 身份和角色
- 账号：用户名、绑定的本机 uid、角色（多个，权限取并集，显示“由哪个角色授予”）、TOTP 状态、锁定状态。
- 角色：admin（锁定徽标，所有编辑入口显示“已锁定”原因）；User 默认角色（当前版本号、出厂版本、版本历史、回滚、重置为出厂，修改前差异预览：多 / 少哪些操作、影响多少账号）；自定义角色（自由增删改）。
- OIDC：客户端、签名密钥（EdDSA / ES256 / RS256，每种独立轮换）、轮换宽限期设置（默认 10 分钟，最低 1 分钟）。
- 默认角色升级提示：升级带来新的出厂默认时只提示，不自动补。管理员在 `/identity/roles` 或 `/identity/roles/user` 时，页面顶部显示一条情境横幅，内容来自 `policy.factory.show`：差异摘要、“查看差异”“重置为出厂”（`policy.role.reset`，按住确认）“忽略此版本”（`policy.factory.dismiss`，点击确认）；收到 `policy.factory.changed` 后刷新。横幅和通知中心的提醒来自同一个后端事件和状态，确认或忽略一次，两处同时消失。
- 删除账号、重置默认角色、轮换签名密钥 = 高危。

### 审计
- 日志表：时间、账号、入口（网页 / CLI / 远程 CLI）、操作、目标、结果、请求 ID；过滤与时间范围；哈希链校验状态。
- 详情（右侧面板）：请求参数（脱敏）、判定依据 explain（允许或拒绝的原因、授予权限的角色）、前后差异。
- 所有页面的“查看审计”入口都跳到这里并带上过滤条件。

### 通知
- 收件箱（`notify.list/count/read/unread/read_all`）：标题、严重程度、主题、对象、次数、最近时间；未读数显示在顶栏。
- 默认角色升级提醒：后端发出的出厂默认更新事件进收件箱，正文带角色名和差异摘要，链接到 `/identity/roles/<角色>?diff=factory`。它和身份和角色页的横幅读同一个后端状态，在任一处确认或忽略后两处同时消失，前端不另存已读标记。
- 后端只有站内收件箱（邮件只是通道槽，启用即拒绝启动；不做告警与外发），所以没有渠道、订阅规则和测试发送。

### 监控
- 受管根目录的监视（`monitor.items`）：登记 / 未登记的条目、外部依赖；发现（`monitor.findings`）按严重程度列出；立即扫描（`monitor.scan`）、检查单个路径（`monitor.check`）。
- 不做 CPU / 内存等指标和告警：指标在后端规划里，告警不做。

### 设置
- 路由 `/settings/$category`，结构、取值顺序、缓存同步、锁定呈现与完整键名表见 platform.md 第 6 节（定稿来源：服务抽象计划 §5.6.2）。面板只读“目录 + 提示”，不认识具体模块。
- 左侧类别分“个人”（外观、语言与时间、确认与交互、通知、列表与日志、布局、插件）与“系统”（登录与令牌、调和与证书、插件）两组；非管理员的“系统”类别禁用、不可点击，悬停显示所需权限。
- 每项一行：标题、说明、控件、默认值、来源（管理员策略 / 用户值 / 默认值）、“恢复默认”；user 项立即保存（个人写，不弹确认），system 项与策略按住确认。
- 插件类别：个人项 plugin.risk_detail、plugin.notify_events；系统项 plugin.allow_forms、plugin.allow_popups、plugin.allow_external_origins、plugin.allow_inspector、plugin.rules。四个全局开关是 Public，在“个人 → 插件”底部只读显示。
- 不可读模块的显示方式是固定设计，不在这里出现。

### 系统信息
- `/system`：daemon 与 CTL 的配置文件设置（含 `web.read_only`）、链路证书代次、版本（`system.config.show`，只读）。

### 插件
- `/plugins`：列表、右侧详情（`?plugin=<id>&tab=permissions|versions|history`）、安装与升级差异对话框，见上文 1.1 节与 platform.md 第 3 节。
