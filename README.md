# AirCLI-Web

`AirCLI-Web` 是 **AirCreach** 控制平面的管理控制台前端工程，基于 React 19、TypeScript、Vite、Tailwind CSS v4、TanStack Router 与 TanStack Query 构建，经构建后由控制端（`AirCLI-CTL`）通过 Go `embed` 内嵌对外提供服务。

## 技术栈

| 类别 | 选型与说明 |
| :--- | :--- |
| 运行框架 | React 19 + TypeScript（严格模式 + `allowImportingTsExtensions`） |
| 构建与测试 | Vite + Vitest 5（`node` / `dom` 双项目分层） + ESLint 零警告 |
| 路由与数据 | TanStack Router（文件式路由） + TanStack Query |
| 样式与动效 | Tailwind CSS v4 + 自定义设计令牌（`light` / `dark` / `glass` / `violet` / `lumen` / `slate` 六套主题） + Radix UI + Motion |
| 图表与地理 | ECharts + d3-geo + cobe + Lucide React |

## 目录结构

```text
AirCLI-Web/
├─ src/
│  ├─ access/         # 离线权限模型、可用性求值、页面门禁与分级确认
│  ├─ api/            # TanStack Query 客户端、Query Key 工厂与领域查询钩子
│  ├─ app/            # 应用装配（AppProviders / AuthenticatedProviders / AppFrame / 声明式导航树）
│  ├─ assets/         # 静态字体、旗帜与内嵌图形资源
│  ├─ brand/          # AirCreach 品牌抽象层（纯 SVG，零硬编码色值）
│  ├─ components/     # 基础组件（base）、复合组件（composite）与图表（charts）
│  ├─ contract/       # 由 AirCLI-CTL 单向同步生成的契约类型、指纹与 airctl 命令表
│  ├─ control/        # HTTP 传输层、SSE 三态重连引擎、WebSocket 终端通道与 Vite 指纹插件
│  ├─ events/         # 全局实时事件流上下文、EventStatusHint 与 Query 桥接
│  ├─ i18n/           # 简体中文 / 英文分册词条与格式化器
│  ├─ layout/         # 四态 AppShell、顶栏、分组侧栏、StatusBar、Inspector、HostSwitcher
│  ├─ modules/        # 23 个生产业务模块（+ 仅开发态挂载的 showcase 样张模块）
│  ├─ motion/         # 动效 Provider、弹簧预设与过渡封装
│  ├─ node-scope/     # 多机作用域存储与上下文
│  ├─ primitive/      # 底层原语（storage / keyboard / loading / material / perf / terminal / theme 等；严禁 common/utils）
│  ├─ routing/        # TanStack Router 唯一封装边界、文件路由表与四态作用域解析
│  ├─ session/        # 登录会话、登出与 401 重定向守卫
│  ├─ settings/       # 账户级与系统级设置目录、首屏缓存与聚合面板
│  ├─ styles/         # 设计令牌（tokens.css）、光学材质（materials.css）与排版主题工具类
│  ├─ testing/        # node/dom 双环境 setup、renderWithProviders 与共享测试夹具
│  └─ theme/          # 主题引擎、六套主题注册表与 Tier C 按需懒加载皮肤包（glass / lumen）
├─ scripts/           # 并发校验流水线（check.mjs）、契约同步、产物守卫与截图脚本
├─ docs/              # 产品级文档中心（engineering / design / archive）
└─ brand-kit/         # AirCreach 品牌视觉探索素材与归档
```

## 常用命令

执行构建或接口相关检查前，需确保本地 `src/contract/` 与控制端仓库 `../AirCLI-CTL` 保持同步：

```bash
# 安装依赖
npm install

# 从 ../AirCLI-CTL 已提交版本同步 RPC 契约、指纹与 airctl 命令表
npm run contract:sync

# 启动本地开发服务器
npm run dev

# 执行完整质量门禁（阶段一并发 typecheck/lint/test，阶段二串行 build + check-dist）
npm run check

# 单独运行各检查项
npm run typecheck
npm run lint
npm run test
npm run build
```

`npm run check` 执行 `scripts/check.mjs` 两阶段流水线（低负载实测约 48.5 秒）：阶段一并发运行 TypeScript 类型检查、`eslint --max-warnings 0 --concurrency 2` 与 Vitest 5 双项目全量测试（47 个 `node` + 109 个 `dom`，共 156 文件 / 1110 用例）；阶段二顺序执行 `vite build` 与 `node scripts/check-dist.mjs`（校验产物零 `showcase` 残留且 `dist/contract-fingerprint.txt` 与 `src/contract/contract.ts` 严格一致）。

## 文档中心

完整文档索引见 [**`docs/README.md`**](./docs/README.md)（跨仓联调待办统一维护在 `AirCLI-CTL/docs/todo/remaining.md`）：

- **工程与架构**：
  - [本地开发、构建拆包与验收指南](./docs/engineering/development-and-build.md)
  - [契约同步、传输层与 SSE 三态实时协议](./docs/engineering/contract-and-realtime.md)
  - [测试分层、隔离规范与质量校验流水线](./docs/engineering/testing-and-quality.md)
- **设计与交互规范**（总览见 [`docs/design/README.md`](./docs/design/README.md)）：
  - [品牌系统与加载占位](./docs/design/brand.md) · [设计令牌](./docs/design/tokens.md) · [六套主题与光学材质](./docs/design/dark-theme.md)
  - [应用外框与导航](./docs/design/app-shell.md) · [组件架构](./docs/design/components.md) · [页面路由与信息架构](./docs/design/pages.md)
  - [权限与确认交互](./docs/design/access-ui.md) · [平台机制](./docs/design/platform.md) · [关键设计决策](./docs/design/decisions.md)
- **历史归档**：[`docs/archive/README.md`](./docs/archive/README.md)（仅作历史参考，不描述当前实现）
