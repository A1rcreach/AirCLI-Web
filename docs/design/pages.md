# 页面结构与导航

实现位置：`src/modules/<模块>/manifest.ts`（每页一个清单）、`src/modules/registry.ts`（注册表）、`src/app/router.tsx`（路由）。
第一阶段所有业务页都是 `PlannedPage` 占位：展示本页规划的信息结构和骨架屏。

## 1. 导航与路由

- 注册表是导航、路由、命令面板、面包屑的唯一来源；新增模块 = 建目录 + 写 manifest + 加进注册表。
- 路由用 hash 路由（`#/services`），产物挂在 CTL 服务任意前缀下都不需要服务端回退规则。
- 每个模块声明 `readPermission`。没有读权限时导航项**仍然显示**，带锁形图标，提示和 `aria-description` 写出原因。
- 分组（侧栏顺序）：

| 分组 | 页面 | 路由 | 读权限（决定导航项是否可读的 op） | 页面用到的 op |
| --- | --- | --- | --- | --- |
| 运行 | 总览 | /overview | — | `system.status`、`identity.whoami`、`notify.count`、`reconcile.status` |
| 运行 | 服务 | /services | `service.list` | `service.list/show/status/logs/unit`、`service.start/stop/restart/enable/disable/uninstall` |
| 接入 | 网关和站点 | /gateway | `gateway.status` | `gateway.status`、`gateway.site.list/set/delete`、`gateway.apply`、`gateway.restart` |
| 接入 | 证书 | /certificates | `cert.list` | `cert.list/show/import/delete/acme`、`cert.remote.list/issue/revoke` |
| 安全 | 身份和角色 | /identity | `identity.account.list` | `identity.account.*`、`policy.show`、`policy.role.*`、`policy.explain`、`identity.oidc.client.*`、`identity.oidc.key.*` |
| 安全 | 审计 | /audit | `audit.authz.list` | `audit.authz.list/verify`、`audit.exec.list/verify` |
| 观测 | 通知 | /notifications | `notify.list` | `notify.list/count/read/unread/read_all` |
| 观测 | 监控 | /monitoring | `monitor.items` | `monitor.items/findings/scan/check` |
| 系统 | 系统设置（daemon + CTL） | /system | `system.settings.show` | `system.settings.show/set`、`system.link.status`、`system.daemon.settings` |
| 开发 | 设计样张 | /showcase | — | — |

读权限直接用 op 名：CTL 服务按账号对该 op 的授权结论（`policy.explain`）决定导航项是否可读，前端不另起权限名。写操作的确认档（普通写 / 高危）由操作表的确认档（`Spec.Confirm`）下发，前端不写死。

## 2. 各页信息结构

通用骨架：页头（分组小标题、页面标题、一句说明、页面级操作）→ 内容区；列表 + 详情页面用两栏 ScrollRegion，选中项的详情也可推到右侧详情面板。

### 总览
- 健康摘要：CTL 服务与守护进程连接；服务运行 / 异常数；即将到期证书；最近一次网关热加载。
- 最近活动：最近 20 条审计事件（谁、哪个入口、什么操作、结果），未读通知。
- 快捷操作：按当前账号权限列出，不可用的写明原因。
- 视觉：唯一使用 hero 光晕 + 航迹线的业务页。

### 服务
- 列表：名称、类型（收编的原生服务 / 内置服务）、运行状态、开机启用、unit 来源；按状态、类型过滤。
- 详情：unit 来源（厂商原件 + `服务名.service.d/50-airctl.conf`，或带 `# airctl base unit` 标记的底座 unit）；drop-in 内容与差异；最近日志（独立滚动、等宽）。
- 内置服务：CTL 服务（`web.ctl_unit`，默认 airctl.service）与网关（`gateway.unit`，默认 airctl-gateway.service），重启走“先回执再重启”，界面提示控制台会短暂断开。
- 操作：启动 / 停止 / 重启 = 普通写（点击 + 气泡）；卸载收编 = 高危（按住确认），对话框里有“按厂商配置重启一次”的勾选框，默认不勾。

### 网关和站点
- 网关状态（`gateway.status`）：unit 状态、管理 socket、已生效配置、各站点证书（`certs`：证书名、指纹、到期、落位状态）；`state.host` 的 `gateway_group`、`placement_root` 只在系统设置里显示。
- 站点（`gateway.site.list/set/delete`）：域名、上游、引用的证书名；新增和编辑表单。站点改动只写 ctl.db，`gateway.apply` 才加载到网关（普通写）。
- 事件（经 `system.events`，均由 CTL 服务发出）：`gateway.applied`、`gateway.load_failed`、`gateway.rolled_back`、`gateway.rollback_failed`（同时有通知）、`gateway.placement_failed`、`gateway.placement_recovered`、`gateway.restarted` / `gateway.restart_failed`、`gateway.uninstalled` / `gateway.uninstall_failed`。页面按事件刷新状态，回滚失败显示通知里给出的修复命令。
- 不做配置预览：后端没有只读的渲染 op。

### 证书
- 清单：站点证书、链路 CA、双向 TLS 客户端证书；到期时间线（30 / 14 / 7 天三档颜色 + 文字）。
- 详情：主体、SAN、指纹、签发者链、用途。签发 = 普通写；吊销、轮换 CA = 高危。

### 身份和角色
- 账号：用户名、绑定的本机 uid、角色（多个，权限取并集，显示“由哪个角色授予”）、TOTP 状态、锁定状态。
- 角色：admin（锁定徽标，所有编辑入口显示“已锁定”原因）；User 默认角色（当前版本号、出厂版本、版本历史、回滚、重置为出厂，修改前差异预览：多 / 少哪些操作、影响多少账号）；自定义角色（自由增删改）。
- OIDC：客户端、签名密钥（EdDSA / ES256 / RS256，每种独立轮换）、轮换宽限期设置（默认 10 分钟，最低 1 分钟）。
- 删除账号、重置默认角色、轮换签名密钥 = 高危。

### 审计
- 日志表：时间、账号、入口（网页 / CLI / 远程 CLI）、操作、目标、结果、请求 ID；过滤与时间范围；哈希链校验状态。
- 详情（右侧面板）：请求参数（脱敏）、判定依据 explain（允许或拒绝的原因、授予权限的角色）、前后差异。
- 所有页面的“查看审计”入口都跳到这里并带上过滤条件。

### 通知
- 收件箱（`notify.list/count/read/unread/read_all`）：标题、严重程度、主题、对象、次数、最近时间；未读数显示在顶栏。
- 后端只有站内收件箱（邮件只是通道槽，启用即拒绝启动；不做告警与外发），所以没有渠道、订阅规则和测试发送。

### 监控
- 受管根目录的监视（`monitor.items`）：登记 / 未登记的条目、外部依赖；发现（`monitor.findings`）按严重程度列出；立即扫描（`monitor.scan`）、检查单个路径（`monitor.check`）。
- 不做 CPU / 内存等指标和告警：指标在后端规划里，告警不做。

### 系统设置
- 守护进程（机器侧）：版本、socket、链路状态、守护进程自身设置。
- CTL 服务：系统设置（与 `airctl system settings` 同一套）：`web.read_only`、登录锁定规则、OIDC 宽限期等；每项显示当前值、默认值、修改人和时间。
- 插件：后端还没有插件模块（规划中），本页不放插件区。
