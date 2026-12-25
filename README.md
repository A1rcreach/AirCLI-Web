# AirCLI-Web

`AirCLI-Web` 是 `airctl` 控制平面的管理控制台前端工程，基于 React 19、TypeScript、Vite、Tailwind CSS v4、TanStack Router 与 TanStack Query 构建，经构建后内嵌或挂载于控制服务 HTTP 入口对外提供服务。

## 技术栈

| 类别 | 选型与说明 |
| :--- | :--- |
| 运行框架 | React 19.3 + TypeScript |
| 构建与测试 | Vite + Vitest (`jsdom`) + ESLint |
| 路由与数据 | TanStack Router（文件路由） + TanStack Query |
| 样式与动效 | Tailwind CSS v4 + 自定义设计令牌（`light` / `dark` / `glass` / `violet` / `slate`） + Radix UI + Motion |
| 图表与图标 | ECharts + Lucide React |

## 目录结构

```text
AirCLI-Web/
├─ src/
│  ├─ access/         # 离线权限模型、角色/策略判定与确认分级
│  ├─ components/     # 基础组件（base）、复合组件（composite）与图表（charts）
│  ├─ contract/       # 由 AirCLI-CTL 同步生成的 RPC/事件契约与权限目录
│  ├─ control/        # 控制面传输层、错误模型、SSE 事件流与 Vite 代理插件
│  ├─ i18n/           # 简体中文 / 英文词条与格式化工具
│  ├─ layout/         # AppShell、三态导航、顶栏、Inspector、HostSwitcher 等
│  ├─ modules/        # 业务功能模块（概览、看板、单机工作区与平台治理）
│  ├─ primitive/      # 键盘快捷键、状态存储等底层能力
│  ├─ routing/        # 文件路由生成配置与路由守卫
│  ├─ settings/       # 账户级与系统级设置目录及控件
│  ├─ styles/         # 设计令牌（tokens.css）、主题工具类（theme.css）与基础样式
│  ├─ testing/        # 测试装配器与全局测试环境初始化
│  └─ theme/          # 主题引擎、五套主题注册与外观运行时
├─ scripts/           # 契约同步、构建产物校验、对比度校验与截图脚本
├─ docs/design/       # 界面、令牌、平台机制与核心设计决策文档
├─ docs/todo/         # 仍未做的界面事项
└─ docs/archive/      # 历史参考，不描述当前实现
```

## 常用命令

执行构建或接口相关检查前，需确保本地 `src/contract/` 与配套控制端仓库 `AirCLI-CTL` 保持同步：

```bash
# 安装依赖
npm install

# 从上级目录 ../AirCLI-CTL 同步 RPC 契约、权限与错误码目录
npm run contract:sync

# 启动本地开发服务器（连接控制端服务）
npm run dev

# 执行完整静态检查、单元测试与生产构建
npm run check

# 单独运行各检查项
npm run typecheck
npm run lint
npm run test
npm run build

# 校验构建产物与契约指纹一致性
node scripts/check-dist.mjs
```

`npm run check` 依次执行 TypeScript 类型检查（`npm run typecheck`）、`eslint --max-warnings 0`、Vitest 全量测试与 Vite 生产构建，不校验构建产物。`npm run build` 依次执行类型检查、Vite 生产构建与 `node scripts/check-dist.mjs`；`scripts/check-dist.mjs` 校验生产产物不含仅限开发环境使用的 `showcase` 样张路由与代码，且产物根目录的 `contract-fingerprint.txt` 存在并等于 `src/contract/contract.ts` 的契约指纹。

## 设计文档

详细设计规范与架构约定见 [`docs/design/README.md`](./docs/design/README.md)。仍未做事项见 [`docs/todo/remaining.md`](./docs/todo/remaining.md)。历史材料见 [`docs/archive/`](./docs/archive/README.md)。

- [品牌规范与字体排印](./docs/design/brand.md)
- [设计令牌与排版阶梯](./docs/design/tokens.md)
- [五套主题与光学材质规范](./docs/design/dark-theme.md)
- [应用外壳与导航布局](./docs/design/app-shell.md)
- [组件目录与状态矩阵](./docs/design/components.md)
- [页面路由与信息架构](./docs/design/pages.md)
- [权限、确认与审计交互](./docs/design/access-ui.md)
- [无障碍、国际化、插件与构建部署](./docs/design/platform.md)
- [核心设计决策记录](./docs/design/decisions.md)
