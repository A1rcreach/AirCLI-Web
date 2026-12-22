# AirCLI-Web 设计文档目录

本目录记录 `AirCLI-Web` 管理控制台的视觉语言、组件规范、信息架构、权限交互与工程约定。所有规范均与前端实现及 `AirCLI-CTL` 后端契约保持一致。

信息架构按 URL 作用域分为三态：全局（无侧栏）、单机工作区（`/hosts/$hostId`）、平台治理（`/governance`）。路由清单见 [pages.md](./pages.md)，外壳见 [app-shell.md](./app-shell.md)。

历史材料见 [`../archive/`](../archive/README.md)，只作参考，不描述当前实现。

## 文档索引

| 文档 | 内容范围 |
| :--- | :--- |
| [brand.md](./brand.md) | AirCreach 品牌抽象层、展示态/实用态双标志、手绘字标与三级轨道星芒加载器 |
| [tokens.md](./tokens.md) | 设计令牌体系、`--brand-*` 主题变量、排版工具类、圆角、阴影、动效、断点与层级约定 |
| [dark-theme.md](./dark-theme.md) | `light` / `dark` / `glass` / `violet` / `slate` 五套主题的变量定义、光学材质参数及 WCAG 对比度基线 |
| [app-shell.md](./app-shell.md) | 三态应用外壳、全局顶栏、单机/治理分组侧栏、`HostSwitcher` 与右侧 `Inspector` |
| [components.md](./components.md) | 基础组件（`base`）、复合组件（`composite`）、图表组件（`charts`）及状态机规范 |
| [pages.md](./pages.md) | 三态路由清单及各业务模块页面层级交互规范 |
| [access-ui.md](./access-ui.md) | 客户端权限评估模型、离线只读约束、分级确认交互及操作审计反馈 |
| [platform.md](./platform.md) | 无障碍支持、国际化规范、路由作用域、插件宿主机制、开发代理与构建校验规范 |
| [decisions.md](./decisions.md) | 关键前端架构与体验设计决策记录 |
