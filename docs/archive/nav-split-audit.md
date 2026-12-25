# 导航拆分审计：Tab 混塞不同概念域 → 独立侧边栏导航项

> 状态：**待评审，尚未实现**
> 审计范围：\`/workspace/programs/AirCLI-Web\`，分支 \`feat/aurora-brand-ui\`，\`src/\` 全部模块、全部路由（\`src/routing/routes/\`）、侧边栏导航定义（\`src/modules/registry.ts\` 的 \`HOST_NAV\` / \`GOVERNANCE_NAV\` / \`GLOBAL_NAV\`）以及全部 \`TabLinks\` / \`role="tablist"\` / 分段切换器 / 以卡片充当切换器的用法。
> 性质：只读审计 + 规范文档。未改动任何业务代码或配置，未 commit，未 push。

## 0. 审计口径

**判定原则（用户明确要求，彻底贯彻）**

- **需拆分**：同一个 Tab 组（含页头下划线 Tab、工具栏胶囊 Tab、以卡片/按钮充当的切换器）里放了**不同概念域**的内容 → 每个概念域升级为**独立侧边栏导航项**。
- **保留为 Tab**：只有**同一概念域**或**同一个对象**的不同视图（例如某一个服务的概览 / 日志 / 资源 / 监控 / 终端）才保留为 Tab。
- 筛选器、时间窗口、视图模式（拓扑/表格、2D/3D）、单选组等**不是导航**，不在拆分范围。

**关于「二级侧边栏」与现有约束的冲突（需评审确认）**

现有代码注释（\`src/layout/nav-types.ts\`、\`src/modules/registry.ts\`）规定：单机工作区为「5 项纯平铺一级侧栏」、平台治理为「7 项轻量平铺目录」，「**严禁二级折叠手风琴**」。当前的 Tab 混塞正是早期「6 个一级域 + 子标签」方案（\`docs/design/app-shell.md\`）留下的结果。

本文中的「二级侧边栏导航项」按以下方式落地，**不违反**「严禁折叠手风琴」：侧栏保持**单层、不可折叠**，在侧栏内用**不可点击的分组小标题（静态分组标签）**把同一原入口拆出的项目归在一组，例如：

\`\`\`
概览与遥测
服务                 ← 静态分组标题
  服务清单
  主机发现
站点与网关           ← 静态分组标题
  站点路由
  TLS 证书
运行时               ← 静态分组标题
  systemd
  Docker
系统与维护           ← 静态分组标题
  系统信息
  跨机同步
  恢复任务
\`\`\`

是否允许静态分组标题、或是否全部平铺为一级项，需评审拍板。

**扫描到的模块**：\`src/modules/registry.ts\` 注册 **16 个模块**（生产 15 个 + 仅开发环境的 \`showcase\`）：overview、dashboard、nodes、runtimes、services、monitoring（主机发现）、sites、certificates、identity、sso、jit、audit、notifications、settings、system、showcase。另有 \`login\` 目录为登录页，不是业务模块。

**扫描到的 Tab / 切换器用法**：\`TabLinks\` 使用于 services（\`ServicesPage\`、\`ServiceDetail\`）、monitoring（\`MonitoringPage\` 两处）、sites（\`SitesPage\`）、certificates（\`CertificatesPage\` 两处）、system（\`SystemPage\`）、nodes（\`NodesScaffold\`、\`SyncJobsPage\`、\`RestoreJobsPage\`）、identity（\`IdentityScaffold\`）、audit（\`AuditPage\`）；自定义按钮切换器：sso（\`SsoPage\`，本地 state、无路由）；\`role="tablist"\`：runtimes（\`Inventory\` 窄屏镜像/网络/卷）、services（\`CreateService\` 模板/自定义、\`ComposeFiles\` 文件切换）；卡片式切换器：runtimes（\`RuntimesPage\` 的 systemd / Docker 卡片导航）。

---

## 1. 总览汇总表

| # | 模块 | 当前侧边栏入口 | 当前 Tab / 切换结构 | 结论 | 目标侧边栏拆分项 | 优先级 |
|---|---|---|---|---|---|---|
| 1 | services 服务 | 单机「服务」\`/hosts/$hostId/services\` | 页头下划线 Tab：**服务清单** / **主机发现** | **需拆分** | 服务清单、主机发现（两个独立侧栏项） | **P0** |
| 2 | monitoring 主机发现 | 无独立入口（藏在「服务」Tab 下）\`/hosts/$hostId/services/discovery\` | 工具栏胶囊 Tab：发现 / 目录归属 / Docker 发现 / 告警 / 服务根 | **需拆分**（顶层随 #1 升级为独立项；内部「告警」属监控告警域，拆出；其余为发现域内视图，保留为 Tab） | 主机发现（发现 / 目录归属 / Docker 发现 / 服务根 保留 Tab）、服务告警 | **P1** |
| 3 | runtimes 运行时 | 单机「运行时」\`/hosts/$hostId/runtimes\` → 重定向到 \`/runtimes/systemd\` | 以两张运行时卡片充当切换器：**systemd** / **Docker** | **需拆分** | systemd、Docker（两个独立侧栏项） | **P0** |
| 4 | sites 站点 | 单机「站点与证书」\`/hosts/$hostId/sites\` | 页头下划线 Tab：**站点路由** / **TLS 证书** | **需拆分** | 站点路由、TLS 证书（两个独立侧栏项） | **P1** |
| 5 | certificates 证书 | 无独立入口（藏在「站点与证书」Tab 下）\`/hosts/$hostId/sites/certificates\` | 外层同 #4；内层胶囊 Tab：站点证书 / 内部通道证书 | **需拆分**（外层随 #4 升级为独立项）；内层同一证书域的两类证书，**保留为 Tab** | TLS 证书（站点证书 / 内部通道证书 保留 Tab） | **P1** |
| 6 | system 系统与维护 | 单机「系统与维护」\`/hosts/$hostId/system\` | 页头下划线 Tab：**系统信息** / **跨机同步** / **恢复任务** | **需拆分** | 系统信息、跨机同步、恢复任务（三个独立侧栏项） | **P0** |
| 7 | nodes 主机接入（治理） | 治理「主机接入」\`/governance/enroll\` | 工具栏胶囊 Tab：主机名录 / 接入向导 / 加入令牌 | **需拆分**（接入向导、加入令牌是接入流程；主机名录是集群清单，可议；按彻底原则列入） | 主机名录、接入向导、加入令牌 | **P2** |
| 8 | nodes 跨机同步 / 恢复任务（单机） | 藏在「系统与维护」Tab 下 | 与 system 共用「系统信息 / 跨机同步 / 恢复任务」Tab 组 | **需拆分**（随 #6） | 跨机同步、恢复任务 | **P0** |
| 9 | identity 身份和权限 | 治理「身份和权限」\`/governance/identity\` | 工具栏胶囊 Tab：账号 / 角色 / API 令牌 / 凭据与集成 | **需拆分**（账号 + 角色 同属授权主体域，二者保留为 Tab；API 令牌、凭据与集成〈远程 CLI 证书〉各自独立） | 账号与角色、API 令牌、凭据与集成 | **P1** |
| 10 | sso 业务 SSO | 治理「业务 SSO」\`/governance/sso\` | 自定义按钮切换（本地 state，无地址）：业务用户 / 活跃会话 / OIDC 应用 / 票据密钥 | **需拆分**（业务用户 + 活跃会话 同属业务用户域，保留为 Tab；OIDC 应用、票据密钥各自独立）；同时需把 Tab 状态改为可直达地址 | 业务用户（含活跃会话 Tab）、OIDC 应用、票据密钥 | **P1** |
| 11 | audit 审计 | 治理「审计」\`/governance/audit\` | 胶囊 Tab：授权审计 / 执行审计（\`?layer=\`） | **保留为 Tab**（同一审计日志域的两个层级视图，共用筛选、哈希链校验与详情） | 不变 | — |
| 12 | settings 设置 | 治理「设置」\`/governance/settings\` | 无 Tab；页内自带分类目录（个人 / 系统分组） | **无 Tab**（页内分类目录本身已是导航，合理） | 不变 | — |
| 13 | nodes 单机概览 \`/hosts/$hostId\`（概览与遥测） | 单机「概览与遥测」 | 无 Tab；单页纵向堆叠（驾驶舱 Hero、遥测 Bento、资产清单、期望状态、危险区）；遥测时间窗口是筛选器 | **无 Tab** | 不变 | — |
| 14 | overview 首页 | 全局顶栏「首页」\`/overview\` | 无 Tab；网格/列表为视图模式 | **无 Tab** | 不变 | — |
| 15 | dashboard 大盘看板 | 全局顶栏「大盘」\`/dashboard\` | 无 Tab；时间窗口为筛选器 | **无 Tab** | 不变 | — |
| 16 | jit 临时提权 | 治理「临时提权」\`/governance/jit\` | 无 Tab | **无 Tab** | 不变 | — |
| 17 | notifications 通知 | 治理「通知渠道」\`/governance/notifications\` | 无 Tab | **无 Tab** | 不变 | — |
| 18 | showcase 设计样张（仅开发） | 无 | 无 Tab | **无 Tab** | 不变 | — |

**统计**

- 扫描模块总数：**16**（生产 15 + 开发态 showcase）。
- **需拆分的模块：9 个** —— services、monitoring（主机发现）、runtimes、sites、certificates、system、nodes（治理「主机接入」及其单机侧的同步/恢复页）、identity、sso。
- 按 Tab 组计的拆分点 **8 处**：①服务清单/主机发现；②主机发现内的「告警」；③systemd/Docker；④站点路由/TLS 证书；⑤系统信息/跨机同步/恢复任务；⑥主机名录/接入向导/加入令牌；⑦账号/角色/API 令牌/凭据与集成；⑧业务用户/活跃会话/OIDC 应用/票据密钥。
- 保留为 Tab：audit 授权/执行审计；同一服务详情的视图 Tab；主机发现内部视图；证书内站点/通道证书；Docker 镜像/网络/卷；新建服务模板/自定义；Compose 文件切换。

**优先级定义**

- **P0**：用户已点名、且混塞最明显的单机工作区入口（服务、运行时、系统与维护）。
- **P1**：单机侧其余混塞（站点与证书）与治理侧混塞了凭据/应用/密钥等不同对象的入口（身份和权限、业务 SSO），以及主机发现内的告警。
- **P2**：同一业务流程内的不同阶段/工具，拆分收益较小或存在争议（主机接入）。

---

## 2. 逐模块详细拆分清单

### 2.1 services 服务 + monitoring 主机发现 —— 需拆分（P0 / P1）

**当前结构与代码路径**

- 单机侧栏只有「服务」一项（\`HOST_NAV\` 中 \`id: "services"\`，\`/hosts/$hostId/services\`）。
- 页头下划线 Tab「服务清单 / 主机发现」在两处重复定义：
  - \`src/modules/services/ServicesPage.tsx\`（约 L83–95，当前项 = 服务清单）
  - \`src/modules/monitoring/MonitoringPage.tsx\`（约 L88–96，当前项 = 主机发现）
- 路由：\`src/routing/routes/_shell/hosts/$hostId/services/index.tsx\`（服务清单）、\`services_.discovery.tsx\`（主机发现，路径逃逸命名）。
- 模块归属：\`findModuleByPath\` 已把 \`/services/discovery\` 归到独立的 \`monitoringModule\`（id \`discovery\`），说明代码层面二者本就是两个模块，只是 UI 上被 Tab 绑在一起。
- 主机发现内部还有第二层胶囊 Tab：发现 / 目录归属 / Docker 发现 / 告警 / 服务根（\`MonitoringPage.tsx\` L121，\`?view=\`，枚举见 \`src/modules/monitoring/search.ts\`）。

**为什么是混塞**

- 「服务清单」是**已纳管服务**的运行与生命周期管理（创建、收养、启停、日志、指标）。
- 「主机发现」是**宿主机扫描与归属判定**：行为异常发现、目录归属、Docker 自动纳管、服务根配置。对象是「尚未或刚被发现的宿主机条目」，不是已纳管服务。
- 二者数据源、权限（\`service.list\` vs \`service.discovery.items\`）、操作节奏都不同，放在一个 Tab 组里让「主机发现」没有自己的侧栏位置，也无法从侧栏看出当前所在域。

**目标拆分**

- 侧栏「服务」分组下两个独立项：**服务清单**（\`/hosts/$hostId/services\`）、**主机发现**（\`/hosts/$hostId/discovery\`，建议从 \`/services/\` 前缀下移出，零兼容）。
- 删除两处页头下划线 Tab。
- 主机发现内部：
  - 保留为 Tab：发现、目录归属、Docker 发现、服务根 —— 同属「发现 → 归属 → 纳管 → 根配置」这一发现域。
  - 拆出：**告警**（正在触发的指标告警，\`service.monitor.alerts\`）属于监控告警域，而非发现域 → 独立侧栏项「服务告警」（建议 \`/hosts/$hostId/alerts\`）。若评审认为主机级告警应与发现共用入口，可降级为保留 Tab（见第 3 节边界说明）。

**迁移要点**

- 更新 \`HOST_NAV\`、\`findModuleByPath\`、命令面板 / 快捷键跳转（\`SETTING_HINTS\` 的 go-to 目标取自 \`MODULES\`）。
- 旧地址 \`/hosts/$hostId/services/discovery\` 不保留兼容跳转（零兼容），同步更新所有站内链接（收养向导、服务详情中的发现相关入口）。
- 侧栏高亮：\`/services/$name/...\` 详情页高亮「服务清单」。

### 2.2 runtimes 运行时 —— 需拆分（P0，用户明确要求）

**当前结构与代码路径**

- 单机侧栏「运行时」（\`/hosts/$hostId/runtimes\`），\`runtimes/index.tsx\` 直接重定向到 \`/runtimes/systemd\`。
- \`src/modules/runtimes/RuntimesPage.tsx\` L52–83：页顶用一个 \`<nav aria-label=runtimes.tabs>\` 渲染两张卡片（\`RUNTIME_KINDS = ["systemd", "docker"]\`），充当 systemd / Docker 切换器；路由 \`runtimes/$kind.tsx\`。
- Docker 页内：磁盘占用、镜像/网络/卷清单（\`Inventory.tsx\`，窄屏用 \`role="tablist"\` 切换镜像 / 网络 / 卷）、引擎配置、扩展组。

**为什么是混塞**

- systemd 单元与 Docker 容器（及其镜像、网络、卷、引擎配置）是**两个独立的运行时概念域**：对象模型、操作、权限、磁盘与配置关注点都不同。
- 当前虽不是 \`TabLinks\`，但卡片切换器承担了同样的「在页内切换不同概念域」职责，与「服务清单 / 主机发现」同类。

**目标拆分**

- 侧栏「运行时」分组下两个独立项：**systemd**（\`/hosts/$hostId/runtimes/systemd\`）、**Docker**（\`/hosts/$hostId/runtimes/docker\`）。
- 删除页顶卡片切换器；\`/runtimes\` 索引可直接落到 systemd 或改为运行时总览（评审决定；建议直接落到 systemd，保持现有默认）。
- 保留为 Tab / 局部切换：Docker 页内的镜像 / 网络 / 卷（同一 Docker 引擎的资源清单视图）。
- 若后续支持 Kubernetes（文案中已有 \`runtimes.kind.kube\`），同样作为独立侧栏项加入「运行时」分组。

**迁移要点**

- 侧栏高亮按 \`kind\` 参数区分；无权限或未安装的运行时仍显示并标注状态，不隐藏。
- 服务清单里的「运行时」筛选胶囊是筛选器，不动。

### 2.3 system 系统与维护（含 nodes 的同步 / 恢复页）—— 需拆分（P0，用户明确要求）

**当前结构与代码路径**

- 单机侧栏「系统与维护」（\`/hosts/$hostId/system\`）。
- 页头下划线 Tab「系统信息 / 跨机同步 / 恢复任务」在三处重复定义：
  - \`src/modules/system/SystemPage.tsx\` L35–45
  - \`src/modules/nodes/SyncJobsPage.tsx\`（tabs 区）
  - \`src/modules/nodes/RestoreJobsPage.tsx\`（tabs 区）
- 路由：\`system/index.tsx\`、\`system/sync/index.tsx\`、\`system/sync/$id.tsx\`、\`system/restore/index.tsx\`、\`system/restore/$id.tsx\`；\`findModuleByPath\` 把 sync / restore 归到 \`nodesModule\`。

**为什么是混塞**

- 「系统信息」：只读的主机代理与控制服务配置清单、内部通道证书代次。
- 「跨机同步」：跨主机同步任务的创建、列表与详情，属于数据分发作业域。
- 「恢复任务」：异地恢复任务（归档传输、目标确认、路径重映射），属于备份恢复域。
- 三者是彼此独立的运维域，各自有任务列表和详情，被塞进同一个「系统与维护」Tab 组。用户提到的「系统更新」「诊断控制」目前代码中**没有对应页面**，不在本次拆分对象内；若后续加入，应按同一原则作为独立侧栏项。服务级「备份」面板位于单个服务详情内，属于该服务对象的视图，保留。

**目标拆分**

- 侧栏「系统与维护」分组下三个独立项：**系统信息**（\`/hosts/$hostId/system\`）、**跨机同步**（\`/hosts/$hostId/sync\`）、**恢复任务**（\`/hosts/$hostId/restore\`）。同步与恢复建议移出 \`/system/\` 前缀（零兼容），体现其独立性。
- 删除三处页头下划线 Tab。

**迁移要点**

- 详情路由同步迁移：\`/sync/$id\`、\`/restore/$id\`，详情页高亮对应侧栏项。
- 更新 \`findModuleByPath\` 的前缀判断与站内链接。

### 2.4 sites 站点 + certificates 证书 —— 需拆分（P1）

**当前结构与代码路径**

- 单机侧栏「站点与证书」（\`/hosts/$hostId/sites\`）。
- 页头下划线 Tab「站点路由 / TLS 证书」：\`src/modules/sites/SitesPage.tsx\` L101–110、\`src/modules/certificates/CertificatesPage.tsx\` L97–106。
- 证书页内层胶囊 Tab「站点证书 / 内部通道证书」（\`CertificatesPage.tsx\` L120 起，\`?view=channel\`）。
- 路由：\`sites.tsx\`、\`sites/$name.tsx\`、\`sites_.certificates.tsx\`、\`sites_.certificates/$name.tsx\`。

**为什么是混塞**

- 站点路由：域名、反向代理上游、网关运行状态与发布。
- TLS 证书：签发（ACME）、续期、到期监控、吊销，以及内部通道证书。
- 证书虽被站点引用，但它有独立生命周期和独立模块（\`certificatesModule\`），属于不同概念域；侧栏名称「站点与证书」本身就暴露了合并。

**目标拆分**

- 侧栏「站点与网关」分组下两个独立项：**站点路由**（\`/hosts/$hostId/sites\`）、**TLS 证书**（\`/hosts/$hostId/certificates\`，建议移出 \`/sites/\` 前缀）。
- 删除外层下划线 Tab。
- 保留为 Tab：证书页内「站点证书 / 内部通道证书」——同一证书域的两类证书清单。

**迁移要点**

- 证书详情 \`/certificates/$name\` 高亮「TLS 证书」；更新 \`findModuleByPath\`。

### 2.5 identity 身份和权限 —— 需拆分（P1）

**当前结构与代码路径**

- 治理侧栏「身份和权限」（\`/governance/identity\`）。
- \`src/modules/identity/IdentityScaffold.tsx\` L27–35：工具栏胶囊 Tab「账号 / 角色 / API 令牌 / 凭据与集成」。
- 路由：\`identity/accounts\`、\`identity/roles\`、\`identity/tokens\`、\`identity/credentials\` 及各自详情。

**为什么是混塞**

- 账号、角色：控制台主体与授权策略，同一「谁能做什么」授权域。
- API 令牌：作用域程序化访问凭据，独立的凭据生命周期（签发、作用域、吊销）。
- 凭据与集成：远程命令行客户端证书（\`cert.remote_cli.*\`），面向远程主机接入的集成凭据。
- 后两者是独立的凭据对象域，与账号/角色管理混在一组；此前「凭据集成」页加载报错也说明它有独立的依赖与状态。

**目标拆分**

- 治理侧栏独立项：**账号与角色**（账号 / 角色 保留为 Tab）、**API 令牌**、**凭据与集成**。

**迁移要点**

- \`/governance/identity\` 索引重定向到账号；各详情页高亮所属侧栏项。

### 2.6 sso 业务 SSO —— 需拆分（P1）

**当前结构与代码路径**

- 治理侧栏「业务 SSO」（\`/governance/sso\`）。
- \`src/modules/sso/SsoPage.tsx\` L17、L40–53：自定义按钮切换「业务用户 / 活跃会话 / OIDC 应用 / 票据密钥」，状态存在 \`useState\`，**没有地址**，刷新或分享链接会回到「业务用户」，也无法从外部直达。

**为什么是混塞**

- 业务用户与活跃会话：业务侧用户目录及其登录会话，同一用户域。
- OIDC 应用：依赖方（客户端）登记，属于应用接入配置域。
- 票据密钥：网关票据签发密钥，属于密钥管理域。

**目标拆分**

- 治理侧栏独立项：**业务用户**（业务用户 / 活跃会话 保留为 Tab）、**OIDC 应用**、**票据密钥**（签名密钥卡片随 OIDC 应用）。
- 每个独立项与保留的 Tab 都使用可直达地址（如 \`/governance/sso/users\`、\`/governance/sso/users?view=sessions\`、\`/governance/sso/oidc\`、\`/governance/sso/tickets\`）。

### 2.7 nodes 主机接入（治理）—— 需拆分（P2）

**当前结构与代码路径**

- 治理侧栏「主机接入」（\`/governance/enroll\`）。
- \`src/modules/nodes/NodesScaffold.tsx\` L34–41：胶囊 Tab「主机名录 / 接入向导 / 加入令牌」。
- 路由：\`governance/enroll/index.tsx\`、\`enroll/setup.tsx\`、\`enroll/tokens.tsx\`。

**为什么列入**

- 按彻底原则：「接入向导」是引导流程，「加入令牌」是接入凭据管理，「主机名录」是已接入主机的集群清单，三者用途不同。
- 争议点：三者都围绕「把主机接入集群」这一流程，也可视为同一域的不同阶段。因此列为 P2，交评审决定；若评审认定同域，可保留为 Tab。

**目标拆分（若通过）**

- 治理侧栏独立项：**主机名录**、**接入向导**、**加入令牌**。

### 2.8 保留为 Tab 的模块

- **audit 审计**：授权审计 / 执行审计（\`?layer=\`）是同一审计日志域的两个层级视图，共用筛选栏、哈希链校验与详情抽屉 → 保留。
- **服务详情 \`ServiceDetail.tsx\` L244 起**：概览 / 日志 / 资源 / 监控与告警 / 扩展面板（含终端）——同一个服务对象的不同视图 → 保留。
- **settings 设置**：页内分类目录（个人 / 系统）本身就是导航，不是混塞 Tab → 不变。
- **单机概览 \`/hosts/$hostId\`**：无子标签，单页堆叠；遥测时间窗口（15 分钟 / 1 小时 / 6 小时 / 24 小时）是筛选器 → 不变。

---

## 3. 保留为 Tab 的反例与设计原则

### 3.1 反例清单（应当保留为 Tab 或局部切换）

| 位置 | 切换项 | 保留理由 |
|---|---|---|
| \`services/ServiceDetail.tsx\` | 概览 / 日志 / 资源 / 监控与告警 / 扩展面板 / 终端 | 同一个服务对象的不同视图 |
| \`audit/AuditPage.tsx\` | 授权审计 / 执行审计 | 同一审计域的两个层级 |
| \`certificates/CertificatesPage.tsx\` 内层 | 站点证书 / 内部通道证书 | 同一证书域的两类证书 |
| \`monitoring/MonitoringPage.tsx\` 内层 | 发现 / 目录归属 / Docker 发现 / 服务根 | 同一发现域的阶段视图（告警除外） |
| \`identity/IdentityScaffold.tsx\` | 账号 / 角色 | 同一授权主体域（拆分后仍同组） |
| \`sso/SsoPage.tsx\` | 业务用户 / 活跃会话 | 同一业务用户域（拆分后仍同组） |
| \`runtimes/Inventory.tsx\` | 镜像 / 网络 / 卷（窄屏） | 同一 Docker 引擎的资源清单 |
| \`services/CreateService.tsx\` | 从模板 / 自定义 | 同一「新建服务」对话框的两种填写方式 |
| \`services/ComposeFiles.tsx\` | Compose 文件切换 | 同一服务的多个文件 |
| 各页筛选器 / 时间窗口 / 视图模式 | 运行时筛选、遥测窗口、大盘窗口、拓扑/表格、2D/3D | 不是导航 |

### 3.2 「侧边栏导航 vs Tab」判定准则

1. **概念域判定**：问「这两项的核心对象是不是同一种东西？」是 → 可做 Tab；否 → 各自成为侧栏项。
2. **对象判定**：切换项是否都在描述**同一个对象实例**（某一个服务、某一张证书）？是 → Tab。
3. **生命周期判定**：两项是否有各自独立的列表、详情、创建流程与权限？是 → 侧栏项。
4. **可达性判定**：用户是否需要从侧栏直接看到并进入该项、或通过链接直达？需要独立入口 → 侧栏项；Tab 必须有可直达地址，禁止只用本地 state（SSO 现状即反例）。
5. **层级上限**：同一页面最多一层 Tab；出现「Tab 里再套 Tab」（服务 → 主机发现 → 发现内部视图）即说明上层应升级为侧栏项。
6. **命名信号**：侧栏项名称里出现「与」「和」（如「站点与证书」「系统与维护」）通常意味着合并了多个域，应检查拆分。
7. **侧栏形态**：侧栏保持单层、不可折叠；拆出的项用静态分组标题归组，不使用折叠手风琴。
8. **零兼容**：拆分后旧路径不保留跳转，站内链接、\`findModuleByPath\`、命令面板与测试同步更新。

### 3.3 待评审问题

1. 侧栏是否允许静态分组标题，还是全部平铺为一级项？
2. 主机发现内的「告警」是否拆为独立「服务告警」项？
3. 治理「主机接入」的三项（P2）是否拆分？
4. \`/runtimes\` 索引落到 systemd，还是新增运行时总览？
