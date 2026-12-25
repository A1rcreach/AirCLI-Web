# 应用外框与信息架构

实现位置：`src/layout/`（外壳、顶栏、侧栏、`HostSwitcher`）、`src/app/AppFrame.tsx`（按作用域装配导航）、`src/modules/registry.ts`（`GLOBAL_NAV`、`HOST_NAV_SECTIONS`、`GOVERNANCE_NAV_SECTIONS`）、`src/routing/scope.ts`（`parseAppScope`）。

作用域由 URL 派生，本机主机 ID 为 `local`：

| 作用域 | 路径前缀 | 外壳 |
| :--- | :--- | :--- |
| 全局 | `/overview`、`/dashboard`、`/notifications` | 无侧栏；顶栏 `GLOBAL_NAV` |
| 单机 | `/hosts/$hostId` | 分组侧栏 `HOST_NAV_SECTIONS`；顶栏 `HostSwitcher` |
| 治理 | `/governance` | 分组侧栏 `GOVERNANCE_NAV_SECTIONS` |
| 个人 | `/account` | 个人侧栏 `buildAccountNavSections`；顶栏返回锚点 + 右侧账号菜单直达 |

## 1. 全局态

全局态不挂侧栏。顶栏主导航：

1. **总览**（`/overview`）
2. **看板**（`/dashboard`）
3. **平台治理**（`/governance/enroll`）

通知铃在顶栏，统一进入全局唯一收件箱 `/notifications`。

## 2. 单机工作区

侧栏按 `HOST_NAV_SECTIONS` 单层静态分组（分组小标题不可点）：

1. **概览**（`/hosts/$hostId`）
2. **服务**：服务清单、主机发现、服务告警（`/hosts/$hostId/services`、`/hosts/$hostId/discovery`、`/hosts/$hostId/alerts`）
3. **边缘网关**：站点与路由、证书（`/hosts/$hostId/sites`、`/hosts/$hostId/certificates`）
4. **运行时**：systemd、Docker（`/hosts/$hostId/runtimes/systemd`、`/hosts/$hostId/runtimes/docker`）
5. **账号**：主机用户、主机用户组（`/hosts/$hostId/users`、`/hosts/$hostId/groups`；单用户 SSH 密钥位于 `/hosts/$hostId/users/$name`）
6. **系统**：系统信息、配置同步、异地恢复（`/hosts/$hostId/system`、`/hosts/$hostId/sync`、`/hosts/$hostId/restore`）

`HostSwitcher` 切换目标主机时保留同级功能页（例如 `/hosts/a/services/nginx/logs` 切到 `/hosts/b/services`）。

## 3. 平台治理

`/governance` 重定向到 `/governance/enroll`。侧栏按 `GOVERNANCE_NAV_SECTIONS`：

1. **主机接入**：主机名录、接入向导、加入令牌（`/governance/enroll`、`/governance/enroll/setup`、`/governance/enroll/tokens`）
2. **身份**：账号、API 令牌、凭据（`/governance/identity/accounts`、`/governance/identity/tokens`、`/governance/identity/credentials`）
3. **单点登录**：用户、OIDC、票据（`/governance/sso/users`、`/governance/sso/oidc`、`/governance/sso/tickets`）
4. **平台**：临时提权、审计、告警外送、备份、系统设置（`/governance/jit`、`/governance/audit`、`/governance/alert-delivery`、`/governance/backups`、`/governance/settings`）

角色页在身份区内：`/governance/identity/roles`。`/governance/settings` 仅承载 `scope === "system"` 的系统级策略设置。

## 4. 个人域

经顶栏右上角 `AccountMenu` 进入，使用独立作用域 `/account`（单层侧栏由后端 `scope === "account"` 目录分类动态生成）：

1. **个人偏好**：`/account/settings`、`/account/settings/$category`
2. **账户与本机**：我的登录会话（`/account/sessions`）、性能与诊断（`/account/performance`）

## 5. 严格分层解耦

- `src/layout/` 不反向引用 `src/modules/`：`Sidebar` 与 `Topbar` 通过导航 props 由 `src/app/AppFrame.tsx` 装配注入。
- 已移除 `SplitView`；沉浸式对象使用独立二级工作台，轻量只读预览使用右侧 `Inspector`。
- 缺乏模块读权限时，对应导航项保持可见并呈 `aria-disabled="true"` 非链接状态。
