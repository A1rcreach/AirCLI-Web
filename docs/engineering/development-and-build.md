# 本地开发、构建拆包与验收指南

本文档面向首次接手 `AirCLI-Web` 的开发者，说明环境前置、日常命令、TypeScript / Vite 工程约束、生产构建拆包策略与联调验收清单。

## 1. 环境与快速启动

- **Node.js**：建议使用 Node.js 22+（与当前 Vitest 5 / Vite / Rolldown 工具链匹配）。
- **配套后端仓库**：默认假设控制端仓库位于上级同级目录 `../AirCLI-CTL`。

```bash
# 1. 安装依赖
npm install

# 2. 同步后端契约与 airctl 命令表（执行构建或接口改动前必做）
npm run contract:sync

# 3. 启动本地开发服务器
npm run dev
```

## 2. 全部 npm 脚本速查

| 命令 | 底层实现 | 用途 |
| :--- | :--- | :--- |
| `npm run dev` | `vite` | 启动本地开发服务器（含 `/showcase` 样张路由，仅开发态挂载） |
| `npm run check` | `node scripts/check.mjs` | **提交前标准门禁**：并发 `typecheck` + `lint` + `test`，随后串行 `vite build` + `check-dist.mjs` |
| `npm run build` | `npm run typecheck && vite build && node scripts/check-dist.mjs` | 类型检查、生产构建与产物边界校验 |
| `npm run preview` | `vite preview` | 本地预览 `dist/` 生产构建产物 |
| `npm run typecheck` | `tsc --noEmit -p tsconfig.json` | 全仓严格 TypeScript 类型检查 |
| `npm run lint` | `eslint . --max-warnings 0 --concurrency auto` | 零警告 ESLint 检查（含路由边界等自定义规则） |
| `npm run test` | `vitest run` | 运行全量 Vitest 双项目测试（`node` + `dom`） |
| `npm run contract:sync` | `node scripts/sync-contract.mjs` | 从 `../AirCLI-CTL` 提交记录同步 `contract.ts` 与 `cli.ts` |
| `npm run shots` | `node scripts/screenshots.mjs` | 运行离线界面截图脚本 |
| `npm run fonts:gen` | `node scripts/gen-fonts.mjs` | 生成本地字体资源 |
| `npm run flags:gen` | `node scripts/gen-flags.mjs` | 生成地区旗帜资源 |

辅助脚本：`scripts/contrast.py`（主题对比度核验）、`scripts/sync-cross-repo-vectors.mjs`（跨仓测试向量同步）。

## 3. TypeScript 与 Vite 配置约定

- **严格编译选项（`tsconfig.json`）**：开启 `strict`、`noUncheckedIndexedAccess`、`noImplicitOverride`、`noUnusedLocals`、`noUnusedParameters`、`noFallthroughCasesInSwitch`、`verbatimModuleSyntax` 与 `isolatedModules`。
- **`.ts` 显式扩展名约束**：`tsconfig.json` 开启 `allowImportingTsExtensions: true`；`vite.config.ts` 及其直接导入的构建插件（如 `./src/routing/vite.ts`、`./src/control/vite.ts`）及其内部对 `../contract/contract.ts` 的引用必须保留 `.ts` 扩展名，以适配 Vite 原生配置加载器（`configLoader: "native"`）并消除无扩展名导入警告。
- **History 路由基准路径**：`vite.config.ts` 固定 `base: "/"`，前端只挂在站点根路径；控制服务 HTTP 入口为非 `/api/`、非 `/assets/` 的 `text/html` 请求回退 `index.html`。

## 4. 生产构建拆包与产物门禁

生产产物输出到 `dist/`，由 `AirCLI-CTL` Go 侧经 `embed` 嵌入最终二进制（Node 仅在构建期使用）。

### 4.1 路由懒加载与 12 组 `vendor-*` 稳定分包

路由插件开启自动按路由拆包（`autoCodeSplitting`）；`vite.config.ts` 按更新频率将第三方依赖稳定划分为 12 个 vendor 块，防止业务改动使高频依赖缓存失效：

- `vendor-react`（`react` / `react-dom` / `scheduler`）
- `vendor-router`（`@tanstack/react-router` 等）
- `vendor-query`（`@tanstack/react-query` 等）
- `vendor-motion`（`motion` / `framer-motion`）
- `vendor-gsap`（`gsap`）
- `vendor-number-flow`（`@number-flow` / `number-flow`）
- `vendor-charts`（`echarts` / `zrender`）
- `vendor-geo`（`d3-geo` / `d3-array` / `topojson-client` / `world-atlas`）
- `vendor-cobe`（`cobe`）
- `vendor-radix`（`@radix-ui` / `@floating-ui` 等）
- `vendor-icons`（`lucide-react`）
- `vendor`（其余 `node_modules/`）

### 4.2 产物指纹与开发态隔离校验（`scripts/check-dist.mjs`）

1. `contractVitePlugin` 在 `dist/contract-fingerprint.txt` 写出当前契约 64 位 SHA-256 指纹。
2. `scripts/check-dist.mjs` 验证：
   - `dist/` 中任何 `.js` / `.css` / `.html` 文件均不包含开发环境专属的 `/showcase` 样张路由与标志文本；
   - `dist/contract-fingerprint.txt` 存在且与 `src/contract/contract.ts` 的 `fingerprint` 严格一致。

## 5. 提交与验收检查清单

- 若后端契约或 CLI 命令有变更，先执行 `npm run contract:sync` 并核对 `git diff src/contract/`。
- 运行 `npm run check`，确认 `typecheck`、`lint`、`test`、`build`、`check-dist` 五项全部通过且退出码为 `0`。
- 若改动涉及外观或主题令牌，确认六套主题（`light` / `dark` / `glass` / `violet` / `lumen` / `slate`）在 `src/architecture.test.ts` 的 WCAG AA 对比度测试全部通过。
