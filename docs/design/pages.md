# 页面路由与信息架构规范

实现位置：`src/routing/routes/`（文件式路由唯一真实源）、`src/routing/scope.ts`（四态作用域解析）、`src/modules/<模块>/manifest.ts`（导航与命令面板元数据）、`src/modules/registry.ts`（模块清单）与 `src/app/navigation/`（声明式导航投影）。

URL 即作用域。本机主机 ID 为 `local`。外壳与导航见 [app-shell.md](./app-shell.md)。

## 1. 导航与路由总览

| 作用域 | 模块 | 路由 | 入口读权限 (`requires`) | 核心职责 |
| :--- | :--- | :--- | :--- | :--- |
| 全局 | 首页 | `/overview` | `system.health` | 全局运行态势墙、主机状态、告警与待处理事项 |
| 全局 | 看板 | `/dashboard` | `system.health` | 高频巡检与实时多维监控 |
| 全局 | 通知 | `/notifications` | `notify.list` | 站内告警/系统事件收件箱 |
| 单机 | 概览与遥测 | `/hosts/$hostId` | — | 单机详情、Sentinel 实时遥测曲线与月度流量 |
| 单机 | 服务 | `/hosts/$hostId/services` | `service.list` | systemd、Docker/Compose、Kubernetes 统一管理、收养向导、日志、指标、监控与终端 |
| 单机 | 主机发现 | `/hosts/$hostId/discovery` | `service.discovery.items` | 目录归属扫描、行为异常、Docker 待纳管与服务根 |
| 单机 | 服务告警 | `/hosts/$hostId/alerts` | `service.monitor.alerts` | 服务行为监控触发的告警清单 |
| 单机 | 网关和站点 | `/hosts/$hostId/sites` | `gateway.status` | 网关进程/沙箱状态及站点域名、路由与证书映射 |
| 单机 | 证书 | `/hosts/$hostId/certificates` | `cert.list` | 站点 TLS 证书与内部通道 CA 证书 |
| 单机 | systemd | `/hosts/$hostId/runtimes/systemd` | `runtime.list` | systemd 引擎状态与引导 |
| 单机 | Docker | `/hosts/$hostId/runtimes/docker` | `runtime.list` | Docker（含 Podman 后端）引擎状态、磁盘、镜像/网络/卷 |
| 单机 | 主机用户 | `/hosts/$hostId/users` | `host_user.list` | 该节点现场用户；点击用户进入 `/hosts/$hostId/users/$name` 管理状态、sudo 与 SSH 密钥 |
| 单机 | 主机用户组 | `/hosts/$hostId/groups` | `group.list` | 该节点现场组；sudo 与 ops 组只读 |
| 单机 | 系统信息 | `/hosts/$hostId/system` | `system.config.show` | 主机代理与控制服务静态配置及内部通道证书代次（只读） |
| 单机 | 配置同步 | `/hosts/$hostId/sync` | `node.sync.list` | 多机配置同步任务下发与结果追踪 |
| 单机 | 异地恢复 | `/hosts/$hostId/restore` | `node.restore.list` | 跨节点恢复计划与路径重映射确认 |
| 治理 | 主机名录 | `/governance/enroll` | `node.list` | 已接入集群的主机名录与 Hub 状态 |
| 治理 | 接入向导 | `/governance/enroll/setup` | `node.hub.status` | 本机接入 Hub 引导 |
| 治理 | 加入令牌 | `/governance/enroll/tokens` | `node.token.list` | 节点加入令牌签发与吊销（创建时单次明文展示） |
| 治理 | 身份和权限 | `/governance/identity/accounts` | `identity.account.list` | 管理员账号、角色、API 令牌与远程 CLI 证书 |
| 治理 | 单点登录 | `/governance/sso/users` | `sso.account.list` | SSO 受管账号、活跃会话、OIDC 与票据 |
| 治理 | 临时提权 | `/governance/jit` | `jit.grant.request` | 临时提权申请、审批队列与有效授权 |
| 治理 | 审计 | `/governance/audit` | `audit.authz.list` | 授权决策链与主机执行双层审计 |
| 治理 | 告警外送 | `/governance/alert-delivery` | `notify.pipeline.status` | 通知渠道配置、告警路由规则、投递管线状态与死信重放 |
| 治理 | 备份治理 | `/governance/backups` | `backup.status` | 声明式定时备份策略、存储目标探测、加密快照校验与恢复密钥治理 |
| 治理 | 系统设置 | `/governance/settings` | — | 平台全局系统策略设置（`scope === "system"`） |
| 个人 | 个人偏好 | `/account/settings` | — | 账户级外观、语言、快捷键与本机偏好设置（`scope === "account"`） |
| 个人 | 我的登录会话 | `/account/sessions` | — | 当前账号活跃登录会话查看与吊销 |
| 个人 | 性能与诊断 | `/account/performance` | — | 前端渲染性能、材质档位与本地诊断观测 |
| 个人 | 个人设置 | `/account/settings` | — | 个人界面偏好、我的登录会话（`/account/sessions`）与性能诊断（`/account/performance`） |
| 开发 *(仅 DEV)* | 设计样张 | `/showcase` | — | 开发期设计令牌与组件状态演示页（不进入生产包） |

缺乏相应读权限时，导航项保持可见，并以 `aria-disabled="true"` 标示为不可进入。经地址直接进入无权页面时，保留该页所属作用域的应用外壳：全局态势保留顶栏与状态栏，单机工作区与平台治理同时保留侧栏。主内容区展示无权说明与 `access.explain` 详情。

### 1.1 完整路由树

```text
/login                                 登录页（应用外壳之外；支持两步 TOTP 验证；?redirect=）
/                                      重定向至 /overview
/_shell                                无路径外壳布局（挂载 AppShell：按作用域装配侧栏、顶栏、状态栏、Inspector）
  /overview                            全局主机态势墙
  /dashboard                           独立看板
  /notifications                       全局收件箱清单与未读管理
  /hosts/$hostId                       单机概览与遥测
    /hosts/$hostId/services            服务列表（搜索、相位/运行时筛选、排序分组）
      /hosts/$hostId/services/new      新建受管服务
      /hosts/$hostId/services/adopt    服务/容器/进程收养向导
      /hosts/$hostId/services/$name    服务详情固定页眉，默认概览标签
        .../logs                       实时与历史日志流
        .../metrics                    实时采样与持久化时序指标（1h / 6h / 24h / 7d）
        /hosts/$hostId/services/$name/monitoring  服务行为监控开关、采集周期与阈值告警规则
        .../x/$panel                   运行时扩展面板（systemd Unit、Docker 进程/日志/终端/备份、Compose 文件、Kubernetes 工作负载）
    /hosts/$hostId/discovery           主机级行为发现、目录归属、Docker 待纳管对象与服务根
    /hosts/$hostId/alerts              服务行为监控告警清单
    /hosts/$hostId/sites | /$name      网关状态与站点反向代理规则
    /hosts/$hostId/certificates | /$name  站点证书清单、到期时间线与内部通道证书 (?view=channel)
    /hosts/$hostId/runtimes/systemd    systemd 运行时探测与引导
    /hosts/$hostId/runtimes/docker     Docker 运行时探测、磁盘占用、引擎预演配置及资产清单
    /hosts/$hostId/users               该节点现场用户与资格
    /hosts/$hostId/groups              该节点现场组与成员
    /hosts/$hostId/users/$name         单用户详情（状态、sudo 与 SSH 公钥）
    /hosts/$hostId/system              只读运行配置快照与通道证书代次
    /hosts/$hostId/sync | /$id         多机配置同步任务
    /hosts/$hostId/restore | /$id      跨节点恢复计划与路径重映射确认
  /governance                          重定向至 /governance/enroll
    /governance/enroll                 主机名录与 Hub 总体状态
    /governance/enroll/setup           接入向导：本机接入 Hub 引导
    /governance/enroll/tokens          加入令牌（创建时单次明文展示）
    /governance/identity               重定向至 /governance/identity/accounts
      /governance/identity/accounts | /$account  账号清单、多角色分配、停启用与关联登录会话
      /governance/identity/roles | /$role        角色列表与详情（?version & ?diff）
      /governance/identity/tokens                作用域 API 令牌
      /governance/identity/credentials | /$kind/$id  远程命令行客户端证书
    /governance/sso/users              SSO 受管账号与活跃会话
    /governance/sso/oidc               OIDC 提供方
    /governance/sso/tickets            一次性签发凭据
    /governance/jit                    临时提权请求、审批与授权回收
    /governance/audit | /$layer/$seq   双层审计日志筛选、哈希链校验及意图/结果互链详情
    /governance/alert-delivery         告警外送平台（概览、渠道、路由规则与投递记录）
    /governance/backups                备份治理（概览、策略、目标、任务与加密快照）
    /governance/settings                 平台系统设置（动态默认首个 system 分类）
      /governance/settings/$category     系统设置分类（受 setting.system.set 门控）
  /account                               重定向至 /account/settings
    /account/settings | /$category       个人偏好（仅 scope === "account"，底部只读展示 public 系统约束）
    /account/sessions                    我的登录会话
    /account/performance                 性能与诊断
  /showcase                            仅 DEV：设计样张（不进入生产包）
```

## 2. 重点模块页面交互规范

### 2.1 登录与会话切换
- **两步验证流程**：`/login` 支持用户名与密码提交，若控制服务要求多因素认证，自动流转至验证码步骤（`OtpField`）；认证失败保持统一错误提示，避免泄露账号存在性。
- **整页重建**：登录成功（跳转至校验通过的站内 `?redirect=`）或退出登录时通过 `hardNavigate` 执行整页刷新，彻底重置各状态仓库；任一控制面请求返回 `401` 时携带当前路径回跳至登录页。

### 2.2 总览、看板与单机作用域
- **总览（`/overview`）**：全局主机态势墙。仅在 `cluster` 模式下且只有 1 台主机、未携带 `?view=all` 时进入该主机单机工作区；返回时带 `?view=all`。各卡片缺权限时在卡片原地说明原因，不整页隐藏。
- **看板（`/dashboard`）**：独立巡检画布，自持实时控制条与面板布局；偏好只存本机 `localStorage`。
- **单机切换**：单机态顶栏集成 `HostSwitcher`，切换目标主机并保留同级功能页。`/hosts/$hostId` 结合 `TelemetryChartGroup` 与 `TrafficBarChart` 展示实时负载与月度流量。

### 2.3 服务管理（`/hosts/$hostId/services`）
- **统一列表与详情布局**：主视图采用全宽列表展示 systemd、Docker/Compose 与 Kubernetes 服务（保留状态筛选、排序与搜索），选中条目进入 `/hosts/$hostId/services/$name`；详情页提供顶部固定服务事实、生命周期操作栏（能力受限时按后端原因禁用并附提示），以及`概览`、`日志`、`指标`、`监控配置（/hosts/$hostId/services/$name/monitoring）`和`扩展面板（/x/$panel）`标签。
- **契约驱动扩展与终端**：服务专有操作与参数表单完全根据契约 `extensions[].params` 动态生成，高危操作经 `AdminOnly` 控制入口可见性；容器交互终端通过独占 WebSocket 会话连接 `src/primitive/terminal` 屏幕模型并支持全屏工作模式。
- **Docker 与 Podman**：当宿主实际引擎为 Podman（`flavor = podman`）时，依据后端返回的 `unsupported` 列表自动标明限制并禁用对应扩展动作，不在前端硬编码特性猜测表。

### 2.4 安全与治理
- **身份和权限**：入口为 `/governance/identity/accounts`，并包含角色页 `/governance/identity/roles`、API 令牌页 `/governance/identity/tokens` 与凭据页 `/governance/identity/credentials`。本页管理平台账号（含 Hub 本机 OS 账号绑定）、角色、令牌与远程 CLI 证书。主机用户、组与 SSH 公钥在当前主机工作区 `/hosts/$hostId/users`、`/hosts/$hostId/users/$name`、`/hosts/$hostId/groups`。新建账号、密钥轮换与签发高敏凭据遵循明文仅单次展示或转由命令行完成的最小暴露原则；内置 `member` 角色预置模板更新提示 `TemplateNotice` 与通知中心共享状态。
- **单点登录**：按页面分为受管账号与活跃会话（`/governance/sso/users`）、OIDC 提供方（`/governance/sso/oidc`）与一次性签发凭据（`/governance/sso/tickets`）。
- **临时提权**（`/governance/jit`）：支撑有时限、限定范围的临时权限申请、批准及撤销。
- **双层审计（`/governance/audit`）**：服务端游标分页串联 `audit.authz.list` 与 `audit.exec.list`，支持按账号、操作前缀、结果、时间范围、精确对象（如 `site:<name>`、`cert:<name>`）、来源入口与请求 ID 检索；授权详情展示意图与执行关联、直观可读的命中规则名称（悬停展示原始规则 ID）、`reason_code` 本地化解释，并严格遵循从意图记录读取脱敏“已保存的请求”。
- **告警外送（`/governance/alert-delivery`）**：统一治理站外通知与告警外送管线，提供渠道配置（Webhook 等外送目标与密钥管理）、事件路由规则、管线健康状态、投递历史及失败重试/死信排查。
- **备份治理（`/governance/backups`）**：提供声明式定时备份与异地加密快照全生命周期治理，涵盖存储目标（S3 / SFTP / 本地目录）连通性与对象锁探测、GFS 保留与 Cron 调度策略、执行记录、快照完整性校验与离线恢复演练，以及遵循私钥不落浏览器原则的 X25519 恢复密钥初始化与轮换仪式。
