# AirCLI-Web 文档中心

本目录是 **AirCreach** 管理控制台前端工程（`AirCLI-Web`）的产品级文档总入口。所有文档均与当前源码及控制端仓库 `AirCLI-CTL` 的现行契约保持一致。

> 跨仓联调与外部环境验证待办（含真实 S3 Object Lock / SFTP / 通知外送及 Sentinel 硬件指标验证）统一维护在 `AirCLI-CTL/docs/todo/remaining.md`，本仓不另建重复待办清单。

## 工程与架构（`docs/engineering/`）

面向前端/全栈开发者与架构审查者，覆盖契约同步、实时通信、测试分层与构建验收：

| 文档 | 内容范围 |
| :--- | :--- |
| [本地开发、构建拆包与验收指南](./engineering/development-and-build.md) | 本地启动、全部 npm 脚本、`tsconfig.json` / `.ts` 扩展名约束、12 组 `vendor-*` 拆包、`check-dist.mjs` 产物门禁与联调验收清单 |
| [契约同步、传输层与 SSE 三态实时协议](./engineering/contract-and-realtime.md) | `contract:sync` 与 SHA-256 指纹校验、`ContractGate`、SSE 三态帧（`data` / `done` / `error`）、永久/瞬态错误分级、`probe` 致命错误单一映射与 5 状态 UI 穷尽映射 |
| [测试分层、隔离规范与质量校验流水线](./engineering/testing-and-quality.md) | `scripts/check.mjs` 两阶段并发流水线、Vitest 5 双项目分层（`node` / `dom`）、测试隔离与防抖动规范、大模块测试拆分范式与 `src/architecture.test.ts` 架构守卫矩阵 |

## 设计与交互规范（`docs/design/`）

面向 UI/UX 与业务模块开发者，覆盖品牌视觉、六套主题材质、四态外壳与权限交互（索引见 [docs/design/README.md](./design/README.md)）：

| 文档 | 内容范围 |
| :--- | :--- |
| [品牌系统与加载占位](./design/brand.md) | AirCreach 品牌抽象层、展示态/实用态双标志、手绘字标、`BrandLoader` 与 `Skeleton` 边界 |
| [设计令牌规范](./design/tokens.md) | `--brand-*` 主题变量、排版工具类、间距、圆角、模糊、动效、断点与终端调色板 |
| [六套主题与光学材质规范](./design/dark-theme.md) | `light` / `dark` / `glass` / `violet` / `lumen` / `slate` 六套主题、材质降级档位与 Tier C 动态皮肤包架构 |
| [应用外框与信息架构](./design/app-shell.md) | 四态应用外壳（全局 / 单机 / 治理 / 个人）、声明式导航投影（`src/app/navigation/`）、`HostSwitcher` 与 `Inspector` |
| [组件架构与目录规范](./design/components.md) | `base` / `composite` / `charts` / `layout` / `primitive` / `modules` 分层职责与状态机规范 |
| [页面路由与信息架构规范](./design/pages.md) | 四态全量路由清单、入口读权限（`requires`）与各业务模块交互约定 |
| [权限与确认交互规范](./design/access-ui.md) | 服务端唯一裁决、客户端可用性求值、离线/只读约束与分级确认按钮族 |
| [平台机制：无障碍、国际化、路由与配置体系](./design/platform.md) | WCAG 2.2 AA、中英双语词条契约、`src/routing/` 路由边界、`setting.catalog` 聚合面板与扩展边界 |
| [关键架构与体验设计决策](./design/decisions.md) | 前端核心架构取舍与长期不变量记录 |

## 历史归档（`docs/archive/`）

- [归档文档索引](./archive/README.md)：早期设计稿与历史评审底稿，**仅作决策参考，不描述当前实现**。
