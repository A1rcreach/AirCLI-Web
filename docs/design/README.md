# AirCLI-Web 设计文档目录

本目录记录 **AirCreach** 管理控制台（`AirCLI-Web`）的视觉语言、组件规范、信息架构、权限交互与平台机制。工程契约、SSE 协议、测试与构建流水线见 [`../engineering/`](../README.md#工程与架构docsengineering)。

信息架构按 URL 作用域分为四态：全局（无侧栏）、单机工作区（`/hosts/$hostId`）、平台治理（`/governance`）、个人域（`/account`）。路由清单见 [pages.md](./pages.md)，外壳见 [app-shell.md](./app-shell.md)。

历史材料见 [`../archive/`](../archive/README.md)，只作参考，不描述当前实现。

## 文档索引

| 文档 | 内容范围 |
| :--- | :--- |
| [brand.md](./brand.md) | AirCreach 品牌抽象层、展示态/实用态双标志、手绘字标、`BrandLoader` 与 `Skeleton` 边界 |
| [tokens.md](./tokens.md) | 设计令牌体系、`--brand-*` 主题变量、排版工具类、圆角、阴影、动效、断点与终端调色板 |
| [dark-theme.md](./dark-theme.md) | `light` / `dark` / `glass` / `violet` / `lumen` / `slate` 六套主题的变量定义、光学材质参数、Tier C 动态皮肤包及 WCAG 对比度基线 |
| [app-shell.md](./app-shell.md) | 四态应用外壳、全局顶栏、单机/治理/个人分组侧栏、声明式导航投影、`HostSwitcher` 与右侧 `Inspector` |
| [components.md](./components.md) | 基础组件（`base`）、复合组件（`composite`）、图表组件（`charts`）、原语（`primitive`）及架构规范 |
| [pages.md](./pages.md) | 四态全量路由清单及各业务模块页面层级交互规范 |
| [access-ui.md](./access-ui.md) | 客户端权限评估模型、离线只读约束、分级确认交互及操作审计反馈 |
| [platform.md](./platform.md) | 无障碍支持、国际化规范、路由作用域边界、设置体系与扩展边界 |
| [decisions.md](./decisions.md) | 关键前端架构与体验设计决策记录 |
