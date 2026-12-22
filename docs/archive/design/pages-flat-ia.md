# 页面路由与信息架构规范

实现位置：`src/routing/routes/`（文件式路由唯一真实源）、`src/modules/<模块>/manifest.ts`（导航与命令面板元数据）、`src/modules/registry.ts`（模块顺序与分组定义）。

## 1. 导航分组与路由总览

侧栏按 `src/modules/registry.ts` 的 `NAV_DOMAINS` 收敛为 **6 个一级域**（总览、服务器、服务、边缘网关、安全与访问、观测与系统），同域子模块由顶栏 `layoutId` 光轨标签切换，通知移入顶栏 `NotificationBell`；所有原路由均保持直达；缺乏模块读权限时，对应导航项保持可见并呈 `aria-disabled="true"` 非链接状态，聚焦或悬停提示原因（直达 URL 进入时外框保留，主区展示无权说明与 `access.explain` 详情）：

| 导航分组 | 模块名称 | 一级路由 | 入口读权限 (`requires`) | 核心职责 |
| :--- | :--- | :--- | :--- | :--- |
| **核心运维** | 总览 | `/overview` | `system.health` | 节点与服务运行态势、告警计数、最近审计与网关状态总览及快速跳转 |
| **核心运维** | 服务 | `/services` | `service.list` | systemd 与 Docker/Compose 统一管理、收养向导、日志、实时指标、监控策略与终端 |
| **核心运维** | 节点与遥测 | `/nodes` | `node.list` | 多机 Hub 状态、节点列表与遥测曲线、月度流量、令牌、同步与异地恢复 |
| **核心运维** | 主机发现 | `/discovery` | `service.discovery.items` | 宿主机目录归属扫描、行为异常发现、触发告警、Docker 自动纳管与服务根管理 |
| **基础设施** | 网关和站点 | `/sites` | `gateway.status` | Caddy 网关进程/沙箱状态及站点域名、路由与证书映射管理 |
| **基础设施** | 证书 | `/certificates` | `cert.list` | 站点 TLS 证书全生命周期（ACME 签发、到期时间线）与内部通道 CA 证书管理 |
| **安全与治理** | 身份和权限 | `/identity` | `identity.account.list` | 管理员账号、内置/自定义角色版本与差异、API 令牌、OIDC 凭据与远程 CLI 证书 |
| **安全与治理** | 单点登录 | `/sso` | `sso.account.list` | SSO 受管账号、活跃会话、OIDC 配置及一次性签发凭据管理 |
| **安全与治理** | 临时提权 | `/jit` | `jit.grant.request` | 临时提权申请、审批队列与有效授权列表 |
| **安全与治理** | 审计 | `/audit` | `audit.authz.list` | 授权决策链与主机执行双层审计日志、服务端游标分页及哈希链完整性校验 |
| **观测** | 通知 | `/notifications` | `notify.list` | 站内告警/系统事件收件箱、严重度筛选与默认角色升级横幅同步处理 |
| **系统** | 运行时 | `/runtimes` | `runtime.list` | systemd 与 Docker（含 Podman 兼容后端）引擎状态、磁盘分布、镜像/网络/卷管理 |
| **系统** | 设置 | `/settings/$category` | — | 账户偏好、系统全局设置与个人活跃登录会话管理 |
| **系统** | 系统信息 | `/system` | `system.config.show` | 主机代理与控制服务静态配置清单及内部通道证书当前代次（只读） |
| **开发** *(仅 DEV)* | 设计样张 | `/showcase` | — | 开发期设计令牌与组件状态演示页（不进入生产包） |

### 1.1 完整路由树

```text
/login                                 登录页（应用外壳之外；支持两步 TOTP 验证；?redirect=）
/                                      重定向至 /overview
/_shell                                无路径外壳布局（挂载 AppShell：侧栏、顶栏、状态栏、Inspector）
  /overview                            全局运维态势总览与 QuickLinks
  /services                            服务列表（搜索、相位/运行时筛选、排序分组）
    /services/new                      新建受管服务（内置模板与自定义 systemd 服务）
    /services/adopt                    服务/容器/进程收养向导
    /services/$name                    服务详情固定页眉，默认概览标签
      /services/$name/logs             实时与历史日志流（支持时间戳、换行与尾部行数配置）
      /services/$name/metrics          实时采样与持久化时序指标（1h / 6h / 24h / 7d）
      /services/$name/monitoring       服务行为监控开关、指标采集周期与阈值告警规则配置
      /services/$name/x/$panel         运行时及前端扩展面板（systemd Unit、Docker 进程/日志导出/终端/备份、Compose 文件）
  /nodes                               节点列表与 Hub 总体状态
    /nodes/$id                         单节点详情、实时 CPU/内存/磁盘/网络遥测图、月度流量与 JIT 授权记录
    /nodes/tokens                      节点加入令牌管理（创建时单次明文展示）
    /nodes/sync | /nodes/sync/$id      多机配置同步任务下发与结果追踪
    /nodes/restore | /nodes/restore/$id  跨节点恢复计划与路径重映射确认
    /nodes/enroll                      本机接入 Hub 引导
  /discovery                           主机级行为发现、目录归属、Docker 待纳管对象与服务根管理
  /sites | /sites/$name                网关状态与站点反向代理规则管理
  /certificates | /certificates/$name  站点证书清单、90 天到期时间线与内部通道证书 (?view=channel)
  /identity                            重定向至 /identity/accounts
    /identity/accounts | /$account     账号清单、多角色分配、本地账号绑定、停启用与关联登录会话管理
    /identity/roles | /$role           角色列表与详情（?version & ?diff 驱动规则摘要及与模板/历史版本对比）
    /identity/tokens                   作用域 API 令牌创建、状态查看与吊销
    /identity/credentials | /$kind/$id 远程命令行客户端证书（cert.remote_cli.*，?kind=remote）
  /sso                                 单点登录治理（账号 / 会话 / OIDC 提供方与票据多视图）
  /jit                                 临时提权请求、审批与授权回收
  /audit | /audit/$layer/$seq          双层审计日志筛选、哈希链校验及意图/结果互链详情
  /notifications                       收件箱清单与未读管理
  /runtimes | /runtimes/$kind          systemd 与 docker 运行时探测、磁盘占用分布、Docker 引擎预演配置及资产清单
  /settings | /settings/$category      聚合设置面板（?scope=system 切换系统设置；/settings/sessions 为我的登录会话）
  /system                              只读运行配置快照与通道证书代次
```

## 2. 重点模块页面交互规范

### 2.1 登录与会话切换
- **两步验证流程**：`/login` 支持用户名与密码提交，若控制服务要求多因素认证，自动流转至验证码步骤（`OtpField`）；认证失败保持统一错误提示，避免泄露账号存在性。
- **整页重建**：登录成功（跳转至校验通过的站内 `?redirect=`）或退出登录时通过 `hardNavigate` 执行整页刷新，彻底重置各状态仓库；任一控制面请求返回 `401` 时携带当前路径回跳至登录页。

### 2.2 总览与多节点作用域
- **总览（`/overview`）**：独立订阅主机代理健康状态、证书到期概览、发现异常计数、未读通知、最近授权请求、网关运行状态，并提供常用入口 `QuickLinks`；各卡片缺权限时在卡片原地说明原因，不整页隐藏。
- **多节点切换**：顶栏集成 `NodeSwitcher`，允许运维人员切换全局或视图当前检视的目标托管节点并在状态栏高亮显示当前作用域；`/nodes/$id` 结合 `TelemetryChartGroup` 与 `TrafficBarChart` 展示实时负载与月度流量分布。

### 2.3 服务管理（`/services`）
- **统一列表与详情布局**：`/services` 主视图采用全宽列表展示 systemd 与 Docker 服务（保留状态筛选、排序与搜索），选中条目进入 `/services/$name` 详情子路由；详情页提供顶部固定服务事实、生命周期操作栏（能力受限时按后端原因禁用并附提示），以及`概览`、`日志`、`指标`、`监控配置（/monitoring）`和`扩展面板（/x/$panel）`标签。
- **契约驱动扩展与终端**：服务专有操作（暂停、信号终止、清空日志、重建、清理等）与参数表单完全根据契约 `extensions[].params` 动态生成，高危操作（如 `purge`、容器终端进入、Compose 文件编辑、备份合并恢复）经 `AdminOnly` 控制入口可见性；容器交互终端通过独占 WebSocket 会话连接 `src/primitive/terminal` 屏幕模型并支持全屏工作模式。
- **Docker 与 Podman 兼容**：当宿主实际引擎为 Podman（`flavor = podman`）时，依据后端返回的 `unsupported` 列表自动标明限制并禁用对应扩展动作，不在前端硬编码特性猜测表。

### 2.4 安全与治理（`/identity`、`/sso`、`/jit`、`/audit`）
- **身份和权限（`/identity`）**：划分为账号、角色、API 令牌（`/identity/tokens`）及凭据与集成四个子页面；新建账号、密钥轮换与签发高敏凭据遵循明文仅单次展示或转由 CLI 完成的最小暴露原则；内置 `member` 角色预置模板更新提示 `TemplateNotice` 与通知中心共享状态。
- **单点登录与临时提权（`/sso`、`/jit`）**：`/sso` 按标签页统一管控联邦账号、有效会话、OIDC 接入与凭据；`/jit` 支撑有时限、限定范围的临时权限申请、批准及撤销操作。
- **双层审计（`/audit`）**：服务端游标分页串联 `audit.authz.list` 与 `audit.exec.list`，支持按账号、操作前缀、结果、时间范围、精确对象（如 `site:<name>`、`cert:<name>`）、来源入口与请求 ID 检索；授权详情展示意图与执行关联、直观可读的命中规则名称（悬停展示原始规则 ID）、`reason_code` 本地化解释，并严格遵循从意图记录读取脱敏“已保存的请求”。
