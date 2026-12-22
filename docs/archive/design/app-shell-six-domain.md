# 应用外框与信息架构（6 域收敛）

## 1. 信息架构
侧栏从 14 个平铺入口收敛为 **6 个一级域**，所有原路由保持直达、零死链；通知中心移入顶栏 `NotificationBell`：
1. **总览**（`/overview`）
2. **服务器**（`/nodes`，子标签：节点、运行时 `/runtimes`）
3. **服务**（`/services`，子标签：服务清单、服务发现 `/services/discovery`）
4. **边缘网关**（`/sites`，子标签：站点、证书 `/certificates`）
5. **安全与访问**（`/identity`，子标签：身份和权限、SSO `/sso`、JIT `/jit`）
6. **观测与系统**（`/audit`，子标签：审计、设置 `/settings`、系统信息 `/system`）

## 2. 严格分层解耦
- `src/layout/` 不反向引用 `src/modules/`：`Sidebar` 与 `Topbar` 通过 `NavDomainItem` / `TopbarBreadcrumb` props 由 `src/app/AppFrame.tsx` 装配注入。
- 已移除废弃的 `SplitView`；沉浸式对象使用独立二级工作台，轻量只读预览使用右侧 `Inspector`。
