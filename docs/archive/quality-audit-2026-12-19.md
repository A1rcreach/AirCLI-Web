# 全前端系统性质量审计（只读）— 2026-12-19

> 审计时间：2026-12-19 10:43–10:50（America/New_York，EST）
> 前端基线：`/workspace/programs/AirCLI-Web`，分支 `feat/aurora-brand-ui`，审计开始时 HEAD `a8bb40d`，报告完成时 HEAD `e70faff`（首页主机卡与星图视觉精修，新增六态分层心跳状态指示原语）。
> **基线变化说明**：审计开始时 HEAD 为 `a8bb40d`，工作区带有并行改造（状态心跳原语 / 首页卡片 / 星图精修）的未提交改动。审计进行中，该并行改造于 10:48 EST 提交为 `e70faff`，工作区 `src/` 随之干净。本审计针对的就是这批内容；提交后复核 `NodeDetail.tsx:47-48`、`CredentialsView.tsx:24` 等关键调用点行号未变，并于 10:49 EST 复跑 `npx vitest run`，结果仍为 105 个文件 / 735 个用例全部通过。本审计未改动、未回滚任何 `src/` 文件。
> 后端对照：`/workspace/programs/AirCLI-CTL`，分支 `main`，HEAD `ed96178`，同样带有未提交的「单机本机遥测通道」改动（`telemetry/hub.go` 等）。前后端契约指纹一致（`b9982157…`）。
> 性质：只读审计。唯一新增文件即本报告；未 commit、未 push。
> 方法：静态代码对照 + 前端测试/类型/lint 实跑。**没有**对运行中的真实后端做 HTTP 实测（本机没有可用的已登录控制服务实例），下文的返回码与错误信息由后端 handler 源码推导，部署环境若配置不同（例如启用了 TCP 通道或 remote_cli）结论会相应变化。

---

## 0. 结论摘要

| 项 | 结果 |
| --- | --- |
| `npx vitest run` | **105 个测试文件 / 735 个用例全部通过**，0 失败（退出码 0） |
| `tsc --noEmit` | 0 错误 |
| `eslint . --max-warnings 0` | 0 警告 |
| P0 崩溃与加载报错 | **4 项**（另附 1 张完整接口清单，8 行） |
| P1 承诺/设计未完整落地 | **7 项** |
| P2 架构不一致、测试盲区与工程债 | **9 项** |
| 已删除符号残留引用 | 未发现（相对导入 666 个文件 0 缺失；tsc 通过） |

一句话：**测试全绿，但线上单机模式照样报错**。原因是前端测试全部经由模块级内存假数据源（`createTest*Source`）渲染，从不经过真实的 OpRPC 传输层，也从不模拟后端的权限分级（`internal` 类 op）与「能力未配置」（`AIR-UNSUPPORTED`）返回；加上没有任何用例打开单机模式下的 `/hosts/local` 详情页。

---

## 1. 测试套件盘点

- 命令：`npx vitest run --reporter=verbose`，开始于 10:43:41 EST，耗时 38.5 s。
- 结果：**Test Files 105 passed (105)；Tests 735 passed (735)**；无失败、无跳过。
- 附带：`tsc --noEmit -p tsconfig.json` 退出码 0；`eslint . --max-warnings 0` 无输出。

### 为什么测试全绿，线上单机模式仍多处报错

1. **假数据源绕过了传输层与后端契约。** 页面测试注入 `createTestNodesSource` / `createTestIdentitySource` 等内存实现。例如 `src/modules/nodes/testing.ts:127` 的 `getDesired` 直接返回内存信封，永远成功；真实后端的 `node.desired.get` 是 `internal` 类 op，任何登录账号调用都会被拒（见 P0-2）。
2. **测试权限快照把 internal op 标成了允许。** `src/modules/nodes/nodes.test.tsx:28` 把 `"node.desired.get"` 放进允许列表并 `verdict(true, …)`，与真实 `access.capabilities` 的判定相反。
3. **没有任何用例渲染单机模式的 `/hosts/local` 详情页。** `nodes.test.tsx` 中详情页用例全部走 `/hosts/n1`、`/hosts/n-tokyo` 等已登记节点；`/hosts/local` 只出现在 sync/restore 子页与证书/系统/服务页。测试用的 `show`（`testing.ts:70`）对未知 id 抛错，但从未以 `id="local"` 触发。
4. **凭据页测试只喂空数组。** `src/modules/identity/testing.ts:74` 的 `remoteCerts` 返回 `data.remote`（默认 `[]`），从不抛出 `AIR-UNSUPPORTED`，所以「未配置链路 CA」这一正常状态在测试里不存在。
5. **没有端到端/契约级测试**连接真实 HubOff 后端；`scripts/` 下只有截图与契约同步脚本。

---

## 2. P0：崩溃与加载报错（含完整单机模式接口清单）

说明：用户看到的「这个页面在渲染或加载时出错」既可能来自路由错误边界（`src/routing/error-boundary.tsx`），也可能来自区块级 `ErrorCallout`（`src/components/composite/ErrorCallout.tsx:37`）——两者共用同一句文案 `page.error.body`。下列问题多数属于后者：**查询失败 → 区块显示通用错误卡 + 后端原始英文报错**，而不是 React 渲染崩溃。

### P0-1 单机模式点击本机卡片进入 `/hosts/local` 报 404「node local not found」

- 前端路由：`src/routing/routes/_shell/hosts/$hostId/index.tsx` 把 `hostId` 原样传给 `NodeDetail`。
- 前端调用：`src/modules/nodes/NodeDetail.tsx:47` → `source.show(id)` → `src/modules/nodes/source.ts:245` 调用 `node.show { id: "local" }`。
- 前端目录模型：`src/primitive/host-directory.ts:10` 明确单机目录的路由 id 为 `"local"`（`src/routing/scope.ts:4` `LOCAL_HOST_ID`），首页卡片链接 `/hosts/$hostId`（`src/modules/overview/HostCard.tsx:163`）。
- 后端：`internal/control/app/node/nodes.go:143-155` `show` 只查 nodes 表，查不到即 `fault.NotFound, "node %s not found"` → **HTTP 404，code `AIR-NOT-FOUND`，message `node local not found`**。单机（HubOff）下本机不登记进 nodes 表，后端没有「local」解析路径。
- 影响：`NodeDetail.tsx:62` 外层 `ResourceView` 以 `detail` 为准，失败即整页错误卡，页面内遥测、签名期望、JIT 面板全部不渲染。
- 同一问题也影响集群模式下的 `/hosts/local` 别名：`src/modules/dashboard/KpiStrip.tsx:102-125`、`panels/ServicesPanel.tsx:105`、`panels/CertsPanel.tsx:71`、`panels/AlertsStreamPanel.tsx:50` 固定链接到 `LOCAL_HOST_ID`；这些链接多指向 services/sites 子页（不调 `node.show`，可正常），但 `HostSwitcher.tsx:129` 承认 `/hosts/local` 在集群里是本机别名，一旦落到概览页同样会以 `node.show("local")` 404。
- 用户口述的「L not found」即此错误信息的语音识别残片。

### P0-2 「签名期望」区块调用 internal 类 op `node.desired.get`，任何账号都被拒

- 前端调用：`src/modules/nodes/NodeDetail.tsx:48` → `src/modules/nodes/source.ts:304` 调用 `node.desired.get { node_id }`，且**没有**用 `useAvailability` 做权限门控。
- 后端契约：`internal/contract/contract.ts:3924` `"node.desired.get": { class: "internal", … }`。
- 后端策略：`internal/control/domain/policy/access.go:273-274` 对 Internal 类直接拒绝，detail 为 `r.Op+" is sent by the control service itself, never for an account"`；dispatch 将其包装为 `AIR-DENIED` → **HTTP 403，code `AIR-DENIED`，message `node.desired.get: node.desired.get is sent by the control service itself, never for an account`**。
- 用户口述「node.deploy.get … sent by the control service itself」即 `node.desired.get`。
- 影响范围：**与单机/集群无关**，任何能打开主机详情的账号都会在「签名期望」卡片里看到错误卡（`NodeDetail.tsx:246` 内层 `ResourceView`）。单机模式下该错误被 P0-1 的整页错误遮住，修复 P0-1 后会立刻暴露。
- 根因定性：前端把一个只供 Spoke/控制服务自身调用的内部 op 当成了账号可读接口；契约里也没有面向账号的「读取当前签名期望」op（`node.desired.submit` 是 admin-only，可写不可读）。

### P0-3 平台治理 › 身份与权限 › 「凭据与集成」在未配置链路 CA 时报错

- 前端调用：`src/modules/identity/CredentialsView.tsx:24` → `src/modules/identity/source.ts:138` 调用 `cert.remote_cli.list`；详情 `src/modules/identity/CredentialDetail.tsx:29` 同样调用。
- 后端链路：`internal/control/app/cert/cert.go:98` → 主机代理 `system.channel.certs` → `internal/app/system/system.go:272-275, 281-283` `linkCA()`，`m.LinkCA == nil` 时返回 `fault.Unsupported, "no link CA: neither the TCP link nor a mutual_tls remote CLI entry is configured"`。
- `LinkCA` 何时为 nil：`cmd/airctl/daemon.go:283-286` `openCA`——网页通道不是 TCP 且未配置 `remote_cli` 时返回 nil。默认单机部署（本地 socket 通道、无远程 CLI）正是这种情况。
- 状态映射：`internal/control/server/server.go:313` `CodeUnsupported → 501` → **HTTP 501，code `AIR-UNSUPPORTED`**。
- 前端处理：`CredentialsView` 没有像 `sites/source.ts:90-92` 那样把 `AIR-UNSUPPORTED` 识别为「未配置」的设计空态，直接把 501 当失败渲染 `ErrorCallout`。
- 定性：这不是 404，而是把「该能力未配置」的正常状态当成错误抛给用户。

### P0-4 证书页「内部通道证书」视图同源报错

- 前端：`src/modules/certificates/CertificatesPage.tsx:125` 的 `?view=channel` 切换 → `src/modules/certificates/ChannelCertsView.tsx:42` → `src/modules/certificates/source.ts:71` 调用 `cert.channel.list`。
- 后端：同一 `channelCerts` → `linkCA()` 路径，同样 **HTTP 501 `AIR-UNSUPPORTED`**，同样的英文报错。`ChannelCertsView` 只处理权限不可用（第 39 行），不处理能力未配置。

### 完整接口清单：单机（HubOff）下缺本机解析路径 / 把正常未配置态当报错

| # | 接口 | 前端调用点 | 后端 handler | 单机实际返回 | 前端表现 | 级别 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `node.show {id:"local"}` | `modules/nodes/source.ts:245`（由 `NodeDetail.tsx:47` 调用） | `control/app/node/nodes.go:143` | 404 `AIR-NOT-FOUND` `node local not found` | `/hosts/local` 整页错误卡 | P0 |
| 2 | `node.desired.get {node_id}` | `modules/nodes/source.ts:304`（`NodeDetail.tsx:48`） | 策略层拒绝，handler `control/app/node/desired.go:73` 根本不会执行 | 403 `AIR-DENIED` `… is sent by the control service itself, never for an account` | 「签名期望」卡片错误卡（所有模式） | P0 |
| 3 | `cert.remote_cli.list` | `modules/identity/source.ts:138`（`CredentialsView.tsx:24`、`CredentialDetail.tsx:29`） | `app/system/system.go:272` `linkCA()` | 无链路 CA 时 501 `AIR-UNSUPPORTED` `no link CA: neither the TCP link nor a mutual_tls remote CLI entry is configured` | 「凭据与集成」错误卡 | P0 |
| 4 | `cert.channel.list` | `modules/certificates/source.ts:71`（`ChannelCertsView.tsx:42`） | 同上 `linkCA()` | 同上 501 `AIR-UNSUPPORTED` | 证书页「内部通道」视图错误卡 | P0 |
| 5 | `node.telemetry.series {node_id:"local"}` | `api/telemetry.ts:43`（`NodeDetail.tsx:52` `useNodeTelemetry(id)`） | `control/app/telemetry/hub.go:470` | 不报错，返回 `[]`；后端未提交改动将单机本机样本记在 `node_id="local"` 下 | 详情页能打开后显示「等待遥测」或空曲线（取决于后端改动是否落地） | P1 |
| 6 | `jit.grant.list {node_id:"local"}` / `jit.grant.request` | `modules/jit/JitNodePanel.tsx:44, 53` | `control/app/jit/module.go:184, 204` | 列表按 node_id 过滤，返回空；申请不校验节点存在，会以 `"local"` 落库 | 不崩溃，但语义上给不存在的节点 id 授权 | P2 |
| 7 | `node.list` | `app/AppFrame.tsx:177`、`layout/HostSwitcher.tsx:76`、`modules/overview/OverviewPage.tsx`、`modules/dashboard/use-dashboard-data.ts:43`、`modules/jit/JitPage.tsx:22`、`modules/nodes/source.ts:241` | `control/app/node/nodes.go:126` | 200，按设计返回 `[]` | 不报错；但直接消费 `node.list` 的页面显示「没有主机」（见 P1-1） | P1 |
| 8 | `gateway.status` | `modules/sites/source.ts:78` | `control/app/gateway/gateway.go:254` | 未配置网关时 501 `AIR-UNSUPPORTED` | **已正确处理**：前端捕获 `AIR-UNSUPPORTED` 返回 null | 正常（可作为 3、4 的修复范例） |

其余宿主机域接口（`service.*`、`runtime.*`、`gateway.site.*`、`cert.list`、`service.discovery.*`、`service.monitor.*`、`system.config.show`）通过 `src/app/sources.ts:63-74` 的宿主机域代理注入 `X-AirCreach-Node`；`/hosts/local` 时 `AppFrame.tsx:88-90` 会 `resetNode()`，不带节点头，请求落在控制面本机，不依赖 nodes 表，静态对照未发现单机 404。节点管理类列表（`node.sync.list`、`node.restore.list`、`node.token.list`）在 HubOff 下返回空数组，不报错。

---

## 3. P1：已承诺或设计中但未完整落地的功能 / 体验缺口

1. **主机目录模型只在首页与切换器落地，其他主机列表仍直接用 `node.list`。** `eebeaef` 引入了统一目录 `src/primitive/host-directory.ts`，但以下位置仍直接消费 `node.list`，单机下显示空：
   - 仪表盘节点矩阵 `modules/dashboard/use-dashboard-data.ts:43` → `panels/NodesMatrixPanel.tsx:77` 显示空态；
   - 治理 › JIT `modules/jit/JitPage.tsx:20-26, 60-63` 显示「暂无可用主机」；
   - 治理 › 主机接入 `modules/nodes/NodesPage.tsx:179-183` 显示「还没有登记的主机。」——与首页「本机在线」相互矛盾。
2. **单机本机遥测链路未闭环。** 后端本机遥测通道仍是未提交改动；前端详情页用路由 id `"local"` 请求 `node.telemetry.series`，首页目录在单机下 `telemetryNodeId = hubNodeId || undefined`（`host-directory.ts`），靠「只有一条样本」兜底匹配。两端对单机本机遥测 id 的约定尚未统一成契约。
3. **错误提示把正常状态当故障，且暴露后端原始英文。** `ErrorCallout` 对 403/404/501 一律显示「这个页面在渲染或加载时出错」，并把后端英文 message 原样列出；缺少「本机」「未配置」「无权限」等设计化状态。
4. **骨架屏与品牌加载动画分层未落地。** `src/primitive/loading/` 不存在；现有 `components/base/Skeleton.tsx` 被 18 个文件使用，`OrbitalLoader` 被 13 个文件使用，选择是各组件自行决定的，没有统一决策入口。
5. **首屏分阶段注水未落地。** `src/primitive/perf/` 目前只有指标采集与降档守卫，没有注水调度。
6. **主题切换编排器未落地。** `src/primitive/theme/` 不存在；进入主机面板闪一下、滚动闪烁（用户反馈）尚未处理。
7. **导航拆分未落地。** `docs/todo/nav-split-audit.md` 状态为「待评审，尚未实现」；服务/发现、systemd/Docker、系统/同步/恢复、站点/证书等仍以 Tab 混排（见 `ServicesPage.tsx:88-89`、`SystemPage.tsx:40-42`、`SitesPage.tsx:106-107`、`RuntimesPage.tsx:61`）。

---

## 4. P2：架构不一致、测试盲区与工程债

1. **测试盲区（根因级）。** 见第 1 节：模块假数据源 + 测试权限快照与真实后端权限分级不一致 + 缺 `/hosts/local` 单机详情用例 + 缺契约/端到端测试。
2. **通知页双路由。** `/notifications`（`routing/routes/_shell/notifications.tsx`）与 `/governance/notifications`（`routing/routes/_shell/governance/notifications.tsx`）渲染同一 `NotificationsPage`；模块清单 `modules/notifications/manifest.ts:7` 写的是 `/notifications`，治理导航 `registry.ts:114` 写的是 `/governance/notifications`。顶栏铃铛与仪表盘链接（`NotificationBell.tsx:68`、`KpiStrip.tsx:147`、`AlertsStreamPanel.tsx:39, 86`）都去 `/notifications`，此时作用域为 global、没有治理侧栏，和从治理侧栏进入的体验不一致。
3. **`_shell` 的 notFound 组件返回 null。** `routing/routes/_shell.tsx:17` `notFoundComponent: () => null`，外壳内未匹配的子路径会渲染空白主区而不是 404 页。
4. **NodeScope 同步发生在 effect 中。** `AppFrame.tsx:80-92` 在 `useEffect` 里按路由设置/重置节点作用域；从远端 Spoke 页面切到 `/hosts/local` 或全局页时，首轮查询可能仍带着上一个 `X-AirCreach-Node`。NodeScope 还持久化在 `sessionStorage`（`node-scope/store.ts`），刷新后首次渲染同样可能短暂沿用旧节点。属于时序隐患，未实测复现。
5. **SSO 页 Tab 不进 URL。** `modules/sso/SsoPage.tsx:17` 用组件内 `useState` 保存当前 Tab，刷新或分享链接会回到「业务用户」。
6. **「local」语义分散。** `LOCAL_HOST_ID`、查询键里的 `"local"`（`api/keys.ts:15`）、后端未提交改动中的遥测 `LocalNodeID = "local"` 三处各自定义，没有单一契约常量。
7. **集群模式下 `/hosts/local` 别名只在切换器里被承认**（`HostSwitcher.tsx:129`），详情页没有把别名解析为本机 Hub 节点 id。
8. **注释中仍保留旧产品名。** `OverviewBentoHero.tsx:57`、`OverviewPage.tsx:35`、`components/charts/TelemetryChartGroup.tsx:46` 注释写有「Komari」，仅为注释，无运行时影响。
9. **工作区有并行未提交改动**（11 个修改文件 + `src/primitive/status/`），审计结论以当时工作区为准；该批提交后建议复跑一次测试与本清单。

### 已删除组件 / API 残留引用扫描（第 3 项审计）

- `BrandAuroraMark`：`src/` 中 0 处引用（该文件在 `eebeaef` 删除）。
- `resolveHostWallItems`：0 处引用。
- 旧 `motion.ts`：`src/` 中无对旧路径的引用；`src/motion/`（`MotionProvider`、`springs` 迁移后的 `SPRING_SNAPPY` 等）与 `src/primitive/motion` 为现行实现。仅 `docs/todo/ui-review.md` 文档提到 `src/primitive/motion.ts`。
- 近 25 次提交中删除的 106 个源文件：逐个按文件名在 `src/` 与 `index.html` 中检索，**0 处残留引用**。
- 相对导入解析：扫描 666 个 `.ts/.tsx` 文件的全部相对 `import`/`from`，**0 个指向不存在的文件**；`tsc` 通过，进一步排除无效导入。
- 结论：未发现运行时导入风险或死引用。

### 路由注册表核对（第 4 项审计）

共核对 `src/routing/routes/` 下全部路由文件。每条路由都有对应页面组件，`tsc` 通过说明组件导入有效。单机模式下的风险标注如下：

| 路由 | 页面组件 | 单机模式结论 |
| --- | --- | --- |
| `/` | 重定向 `/overview` | 正常 |
| `/overview` | `OverviewPage` | 正常（目录模型合成本机） |
| `/dashboard` | `DashboardPage` | 不报错；节点矩阵空态失真（P1-1）；KPI 链接固定 `/hosts/local/...` |
| `/notifications` | `NotificationsPage` | 正常（双路由，P2-2） |
| `/hosts/$hostId/` | `NodeDetail` | **`hostId=local` 整页错误（P0-1）**；其他已登记节点可打开，但「签名期望」错误（P0-2） |
| `/hosts/$hostId/services`、`/services/`、`new`、`adopt`、`$name`（概览/logs/metrics/monitoring/`x/$panel`） | 服务相关页 | 静态对照未见单机特有失败 |
| `/hosts/$hostId/services/discovery` | `MonitoringPage` | 静态对照未见单机特有失败 |
| `/hosts/$hostId/sites`、`sites/$name` | `SitesPage` / `SiteDetail` | 正常（未配置网关已处理） |
| `/hosts/$hostId/sites/certificates`、`$name` | `CertificatesPage` / `CertificateDetail` | 默认站点证书视图正常；**`?view=channel` 报 501（P0-4）** |
| `/hosts/$hostId/runtimes` | 重定向 `systemd` | 正常 |
| `/hosts/$hostId/runtimes/$kind` | `RuntimesPage` | 静态对照未见单机特有失败 |
| `/hosts/$hostId/system`、`system/sync`、`system/sync/$id`、`system/restore`、`system/restore/$id` | `SystemPage` / 同步 / 恢复 | 静态对照未见报错；单机下同步/恢复列表为空属预期 |
| `/governance/` | 重定向 `/governance/enroll` | 正常 |
| `/governance/enroll`、`setup`、`tokens` | `NodesPage` / `EnrollPage` / `TokensPage` | 不报错；主机名录空态失真（P1-1） |
| `/governance/identity/` → `accounts`、`accounts/$account`、`roles`、`roles/$role`、`tokens` | 身份相关页 | 静态对照未见单机特有失败 |
| `/governance/identity/credentials`、`credentials/$kind/$id` | `CredentialsView` / `CredentialDetail` | **无链路 CA 时报 501（P0-3）** |
| `/governance/sso` | `SsoPage` | 正常（Tab 不进 URL，P2-5） |
| `/governance/jit` | `JitPage` | 不报错；显示「暂无可用主机」（P1-1） |
| `/governance/audit`、`audit/$layer/$seq` | `AuditPage` | 静态对照未见单机特有失败 |
| `/governance/settings/` → `$category` | `SettingsPage` | 静态对照未见单机特有失败 |
| `/governance/notifications` | `NotificationsPage` | 正常 |
| `/login` | 登录页 | 正常 |
| `/showcase` | 仅开发态 | — |

### 导航注册表 vs 侧边栏渲染（第 5 项审计）

- 生产模块清单 `MODULES` 共 16 项注册：overview、dashboard、nodes、runtimes、services、monitoring(discovery)、sites、certificates、identity、sso、jit、audit、notifications、settings、system，加开发态 showcase；去掉 showcase 为 15 个生产模块。
- 实际侧栏由 `AppFrame.tsx` 按作用域渲染：全局态无侧栏，顶栏 `GLOBAL_NAV` 3 项（总览 / 仪表盘 / 平台治理）；主机态 `HOST_NAV` 5 项；治理态 `GOVERNANCE_NAV` 7 项。侧栏项的路径模板与路由表一一对应，**未发现死链接**。
- 高亮：主机态按 `scope.section` 匹配，`services/discovery` 归入 services、`sites/certificates` 归入 sites，符合当前「Tab 归属」设计；`findModuleByPath` 对 discovery 与 certificates 单独映射到 monitoring / certificates 模块，用于最近访问记录，逻辑一致。
- 不一致项：
  - 通知模块清单路径 `/notifications` 与治理导航 `/governance/notifications` 不一致（P2-2）。
  - `certificates`、`monitoring` 两个模块没有独立侧栏入口，只能通过 Tab 到达——属于导航拆分审计已记录的待拆项（P1-7）。
  - 单机模式下治理侧栏仍显示「主机接入」「JIT」，进入后是空名录（P1-1），不是死链但语义失真。
  - 未发现重复侧栏入口。

---

## 5. 修复批次建议（先修 P0，再做新功能）

**批次 A — P0 止血（优先于任何新功能）**
1. 本机解析路径：后端为 `node.show`（以及后续所有按节点 id 读取的 op）增加单机/本机 Hub 的 `local` 解析；或前端在 `/hosts/local` 详情页不调用 `node.show("local")`，改走本机详情来源。集群下 `/hosts/local` 别名一并解析为本机 Hub 节点 id。补回归测试：单机模式点击本机卡片 → 详情页正常渲染。
2. 签名期望：前端停止调用 internal 类 `node.desired.get`；由后端提供面向管理员账号的只读接口，或在本机/无期望时显示设计化空态。无论如何不再向用户展示原始拒绝信息。
3. 凭据与集成、证书内部通道视图：把 `AIR-UNSUPPORTED`（链路 CA 未配置）识别为「未启用远程 CLI / 内部 TCP 通道」的设计空态，参照 `sites/source.ts` 对 `gateway.status` 的处理。

**批次 B — 测试补盲（与批次 A 同批交付）**
- 增加契约级测试：用真实传输层 + 模拟 HubOff 后端响应（404 `node local not found`、403 internal-only、501 `AIR-UNSUPPORTED`、`node.list → []`）渲染 `/hosts/local` 全部子路由与治理各页。
- 测试权限快照改为与后端 `access.capabilities` 一致（internal op 必须为拒绝）。

**批次 C — P1 一致性**
- 所有主机列表统一改用 `primitive/host-directory`（仪表盘节点矩阵、JIT、主机接入）。
- 统一单机本机遥测 id 约定，前后端对齐。
- `ErrorCallout` 按错误码区分「未配置 / 无权限 / 不存在」，不复用崩溃文案。

**批次 D — 新功能与体验（P0 清零后）**
- 导航拆分（评审通过后）、`src/primitive/loading/` 骨架屏与品牌加载器、首屏分阶段注水、主题切换编排器、进入/滚动闪烁修复。

**批次 E — P2 工程债**
- 通知双路由归一、`_shell` 404 空白、NodeScope 同步时序、SSO Tab 进 URL、`local` 常量统一、清理注释中的旧产品名。
