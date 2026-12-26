# 测试分层、隔离规范与质量校验流水线

本文档说明 `AirCLI-Web` 的测试环境分层、状态隔离与防抖动约定、架构守卫矩阵，以及 `npm run check` 两阶段并发校验流水线。

实现位置：`scripts/check.mjs`、`vite.config.ts`、`src/testing/`、`src/architecture.test.ts`。

## 1. `npm run check` 两阶段校验流水线

`npm run check` 运行 `scripts/check.mjs`，采用「**阶段一纯读并发 → 阶段二串行构建与产物校验**」架构，避免多工具争用 `routeTree.gen.ts` 与 `dist/`，低负载实测总耗时约 **48.5 秒**：

1. **阶段一（并发执行，纯只读无写竞态）**：
   - `typecheck`：`npx tsc --noEmit -p tsconfig.json`（单核）
   - `lint`：`npx eslint . --max-warnings 0 --concurrency 2`（限制 2 核，与测试共享 CPU 不抢占）
   - `test`：`npx vitest run`（最多 4 worker）
   任一步骤失败即原样输出其完整 `stdout` / `stderr` 并以非零码退出。
2. **阶段二（顺序执行）**：
   - `build`：`npx vite build`（生成 `dist/` 与 `dist/contract-fingerprint.txt`）
   - `check-dist`：`node scripts/check-dist.mjs`（校验零 `showcase` 残留与契约指纹一致）

> 单独运行 `npm run lint` 时使用 `--concurrency auto` 以吃满空闲核心；在 `scripts/check.mjs` 并行流水线中显式限制 `--concurrency 2` 以获得最佳整体吞吐。

## 2. Vitest 5 双项目分层（`node` / `dom`）

`vite.config.ts` 将全部测试拆为两个 Vitest `projects`，共享 `pool: "threads"`、`isolate: false`、`maxWorkers: Math.min(4, Math.max(1, availableParallelism()))` 与 `css: false`：

| 项目 | 运行环境 | Setup 文件 | 覆盖范围 | 当前规模 |
| :--- | :--- | :--- | :--- | :--- |
| `node` | `node`（无 jsdom 开销） | `src/testing/setup-node.ts` | `src/**/*.test.ts`（排除 `DOM_TS_TESTS`） | 47 个测试文件 |
| `dom` | `jsdom` | `src/testing/setup.ts` | `src/**/*.test.tsx` + `DOM_TS_TESTS` | 110 个测试文件 |

全仓共 **157 个测试文件、1113 条用例**。当前明确保留在 `dom` 项目的 6 个 `.test.ts` 文件（`DOM_TS_TESTS`，因直接依赖 DOM / Storage / 样式 API）：

- `src/app/nav-memory.test.ts`
- `src/primitive/material/material.test.ts`
- `src/primitive/perf/prefetch.test.ts`
- `src/primitive/soundscape/soundscape.test.ts`
- `src/primitive/storage/storage.test.ts`
- `src/theme/theme-engine.test.ts`

**编写新测试原则**：纯模型、解析器、契约/路由/架构守卫一律写成 `.test.ts` 自动落入 `node` 项目；仅当测试真正渲染 React 组件或读写浏览器 DOM API 时才使用 `.test.tsx`（或加入 `DOM_TS_TESTS`）。

## 3. 测试隔离与防抖动规范

由于启用了 `isolate: false` 与多线程 worker 复用，测试必须严格做到**零跨用例/跨文件状态残留**：

- **`src/testing/setup-node.ts`**：每个用例 `afterEach` 强制执行 `vi.useRealTimers()`、`vi.restoreAllMocks()`、`vi.unstubAllGlobals()`。
- **`src/testing/setup.ts`**：
  - 启用 `MotionGlobalConfig.skipAnimations = true`：jsdom 无真实合成帧率，跳过动画逐帧推进使 `AnimatePresence` 退场立即收敛，彻底根治高负载下 Drawer / Dialog 退场动画超时抖动（零生产代码修改）。
  - 预设 `HTMLCanvasElement.prototype.getContext = () => null`、`ResizeObserverStub`、`window.matchMedia` 等浏览器 API stub，消除 ECharts / WebGL 探测噪音。
  - `afterEach` 清理 DOM（`cleanup()`）、timers / mocks / globals、`document.documentElement` 全部主题属性与 `--font-scale`、`localStorage.clear()`、`sessionStorage.clear()` 及 `resetNavMemory()`。
- **`renderWithProviders`（`src/testing/render-with-providers.tsx`）**：默认为 `createNodeScopeStore` 注入独立 `memoryStorage()`，避免单机主机作用域状态通过全局 `sessionStorage` 在并发测试间互相污染。
- **Toast 断言统一经视口原语（`src/testing/toast.ts`）**：Radix Toast 会在视口 region（`role="region"`，`aria-label="Notifications (F8)"`）之外异步挂载屏幕阅读器播报节点 `<span role="status" aria-live="assertive">Notification …</span>`（两帧后出现、约 1 秒后移除）。全局 `getByText` / `findByText` 用正则或子串匹配 Toast 文案时，会在播报节点存在的窗口内命中两个节点而偶发失败。断言可见 Toast 一律使用 `findToast` / `getToast` / `queryToast`（或 `withinToastViewport()`），它们只在视口内查询；生产无障碍播报保持不变，并由 `src/components/base/ToastProvider.test.tsx` 在播报节点已挂载的时序下锁定该行为。不要用 `getAllByText(...)[0]` 之类的局部绕过，也不要用全局 `defaultIgnore` 屏蔽 `role="status"`（会误伤业务状态节点）。
- **测试替身隔离**：所有 `*/testing.ts` 替身仅允许测试文件与离线截图脚本引入，运行时代码引入会触发 `src/architecture.test.ts` 失败；测试权限快照（`createTestFactSource` / `verdict`）同样不得把契约 `internal` 类 op 标为允许。

## 4. 大型模块测试拆分范式

单文件超过 500 行或混装「纯模型 + 交互表单 + 流式状态」的测试应按职责拆分为纯逻辑 `model.test.ts`（走 `node` 环境）与按场景划分的 `.test.tsx`：

- **服务模块（`src/modules/services/`）**：已按场景拆分为 `model.test.ts`（纯逻辑）、`services.test.tsx`（列表与主工作流）、`adopt.test.tsx`（收养向导）、`create-service.test.tsx`（创建服务）、`logs-stats.test.tsx`（日志与指标）、`compose.test.tsx`、`container-tools.test.tsx`、`monitor-config.test.tsx`、`terminal-scope.test.tsx`、`use-streams.test.tsx`，共享夹具沉淀在 `src/testing/service-fixtures.ts`。
- **备份治理模块（`src/modules/backups/`）**：已拆分为 `model.test.ts`（策略/目标表单与状态模型，`node` 环境）与 `backups.test.tsx`（页面交互与确认流程，`dom` 环境）。

## 5. 静态架构守卫矩阵（`src/architecture.test.ts`）

`src/architecture.test.ts` 内置全仓 TypeScript AST 缓存解析，在每次 `vitest run` 中自动强制执行以下不变量：

- **零假实现与装配边界**：运行时代码无 `*/testing`、无 fake/mock/demo 数据源，数据源仅在应用装配点经动态 `import()` 懒加载创建。
- **严格目录与单向分层**：禁止 `common` / `utils` / `helpers` / `misc` / `shared` 杂物目录；全仓非测试文件遵守零白名单有向分层矩阵，且依赖图 Tarjan SCC 严格为 `0`（无循环依赖）。
- **跨模块边界**：模块间仅允许经 `public.ts` / `manifest.ts` / `settings.ts` 引用，禁止跨模块穿透 `useSources()` 后门，`src/layout/` 不反向依赖 `src/modules/`。
- **契约与数据层统一**：业务模块禁止直接从 `@tanstack/react-query` 导入 `useQuery`（统一经 `src/api`）、禁止手写裸 `queryKey` 或直接 `invalidateQueries`、禁止手写 `Wire*` 或使用 `as unknown as` 绕过契约、禁止引用 `internal` 类 op。
- **视觉与平台守卫**：`src/brand/` 零硬编码色值且完全独立；每套主题完整定义 `--brand-*` 令牌并满足 WCAG AA 对比度；业务模块禁止按具体主题名做分支；`Motion` 元素禁止写入行内 `translate`（避免覆盖 Tailwind v4 居中定位）；`localStorage` 访问收口至 `src/primitive/storage/` 且键名统一 `aircli.` 前缀；`BrandLoader` 仅限启动门控与未知目标整页路由切换；全局 `keydown` 分发唯一收口至 `ShortcutProvider`。
