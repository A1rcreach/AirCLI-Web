# 契约同步、传输层与 SSE 三态实时协议

本文档说明 `AirCLI-Web` 与 `AirCLI-CTL` 的接口契约同步机制、运行期指纹校验、SSE 三态实时事件协议及终端 WebSocket 会话通道。

实现位置：`src/contract/`、`src/control/`、`src/events/`、`src/layout/StatusBar.tsx`、`scripts/sync-contract.mjs`、`scripts/check-dist.mjs`。

## 1. 契约同步与单向生成（`npm run contract:sync`）

前端不手写后端 Wire 类型或 CLI 命令表，所有契约产物均通过 `scripts/sync-contract.mjs` 从控制端仓库（默认 `../AirCLI-CTL`）的**已提交版本**（`git show`，不读工作区未提交文件）单向同步：

```bash
# 默认同步 ../AirCLI-CTL 的 HEAD
npm run contract:sync

# 指定提交或仓库路径
npm run contract:sync -- <commit-or-ref> [../AirCLI-CTL]
```

同步脚本执行三项强校验：

1. **生成物来源校验**：目标提交的 `internal/contract/contract.ts` 必须由 `tools/apigen` 生成。
2. **SHA-256 指纹一致性校验**：现场计算同一提交 `internal/contract/contract.json` 的 SHA-256 哈希，必须与 `contract.ts` 声明的 `export const fingerprint` 逐字节一致（当前基线指纹前缀 `e959eb90...`），否则拒绝写入。
3. **CLI 命令表同步**：从同一提交 `docs/spec/cli.md` 的 `<!-- cli:begin -->` … `<!-- cli:end -->` 提取全部 `airctl` 命令生成 `src/contract/cli.ts`。前端界面文案或源码中出现的每一条 `airctl ...` 提示均受 `src/contract/cli.test.ts` 校验，防止文档/提示与真实 CLI 漂移。

**类型约束**：`src/architecture.test.ts` 禁止生产代码手写 `interface Wire*` / `type Wire*`，业务模块一律直接使用 `src/contract/contract.ts` 生成类型或 `OpResults[K]` 推导，并禁止调用或引用任何 `internal` 类操作。

## 2. 契约指纹门禁与产物校验

前后端契约一致性由三道关口共同守卫：

| 关口 | 位置 | 行为 |
| :--- | :--- | :--- |
| 构建期产物标记 | `src/control/vite.ts`（`contractVitePlugin`） | 生产构建时在 `dist/contract-fingerprint.txt` 写入 `src/contract/contract.ts` 的 64 位十六进制指纹 + 换行，供后端 `websync` 校验。 |
| 产物守卫脚本 | `scripts/check-dist.mjs`（已并入 `npm run check` 与 `npm run build`） | 校验 `dist/contract-fingerprint.txt` 存在且等于当前 `src/contract/contract.ts` 指纹，并扫描构建产物零 `showcase` 样张残留。 |
| 运行期契约门 | `src/control/contract-guard.ts` + `ContractGate` | 应用启动时经 `GET /api/contract`（利用浏览器 ETag / 304）核对指纹；所有控制面请求自动附带 `X-AirCreach-Contract` 头；一旦不匹配或运行中收到 `409 AIR-CONTRACT`，立即阻断操作并引导刷新。 |

## 3. SSE 三态实时协议（`src/control/sse.ts`）

全局事件流（`GET /api/events`）与单机 Sentinel 遥测流共用 `src/control/sse.ts` 中的唯一可重连 SSE 引擎（`createReconnectingSse`），业务层不再各自维护重连状态机。

### 3.1 强类型三态协议帧与 5 状态机

后端与前端对齐三态协议帧 `SseFrame<T>`：

- `{ kind: "data", data: T }`：正常业务数据帧（命名事件或默认 `onmessage`）。
- `{ kind: "done" }`：收到协议层 `event: done`，流正常结束，**不再重连**。
- `{ kind: "error", error: SseErrorPayload }`：收到结构化 `event: error` 帧，载荷为 `{ code, detail, request_id? }`（畸形载荷兜底为 `{ code: "AIR-INTERNAL", detail: "err.detail.internal" }`）。

引擎对外暴露 5 态 `SseStatus`：`connecting`（首次连接中）、`live`（已连接）、`reconnecting`（裸断开或瞬态错误，指数退避重连中）、`done`（正常结束）、`error`（永久错误或致命探活错误，已停止重连）。

### 3.2 永久错误 vs 瞬态错误与探活（`probe`）单一映射

- **永久性错误码集合（`PERMANENT_SSE_ERROR_CODES`）**：与 `AirCLI-CTL` 单一真相源对齐，包含 7 个错误码：
  `AIR-DENIED`、`AIR-NOT-FOUND`、`AIR-INVALID`、`AIR-CONFLICT`、`AIR-CONTRACT`、`AIR-UNSUPPORTED`、`AIR-SAFETY-CHECK`。
  收到上述任一错误码时，相同请求/凭据重连不可能成功，引擎立即进入 `error` 态、停止重连、写入 `lastError` 并触发 `onError`。
- **瞬态错误与裸断开**：其余错误码（`AIR-UNAVAILABLE`、`AIR-INTERRUPTED`、`AIR-SERVICE-FAILED`、`AIR-COMMAND-FAILED`、`AIR-INTERNAL`）及网络裸断开均按指数退避（默认 1s 起步，上限 30s）自动重连。
- **致命 `probe` 错误单一映射**：当退避触发探活（如 `identity.whoami`）并抛出满足 `isFatalSseProbeError` 的 `ControlError`（HTTP `401` / `403`、`AIR-DENIED` 或 `contractMismatch`）时，统一经 `sseErrorPayloadFromControlError(err)` 映射为与 `event: error` 同构的 `SseErrorPayload`，写入 `lastError`、切入 `error` 态并只触发一次 `onError`。
- **对称防重入守卫**：`halted` 标记与递增 `generation` 计数器同时保护 `closed-only`（全局事件流，仅在 `readyState === CLOSED` 时接管）与 `always`（遥测流，`onerror` 即重建）两种模式，确保 `close()` / `reconnect()` / 退避过期后的迟到 `probe` 回调不会误写状态，旧 `onerror` 也不会把 `error` 覆盖回 `reconnecting`。

### 3.3 UI 5 状态穷尽映射与事件合批重读

两处实时状态展示组件均通过 TypeScript `satisfies Record<EventStreamStatus, ...>` 强制穷尽 5 态，编译期杜绝漏态：

| `SseStatus` | `StatusBar`（`src/layout/StatusBar.tsx`） | `EventStatusHint`（`src/events/EventStatusHint.tsx`） |
| :--- | :--- | :--- |
| `live` | 绿点脉冲 + `status.live` | 不显示（`null`） |
| `connecting` | 黄点 + `status.connecting` | 不显示（`null`） |
| `reconnecting` | 红点 + `status.reconnecting` | 显示 `events.reconnecting` |
| `done` | 黄点 + `status.ended` | 显示 `events.ended` |
| `error` | 红点 + `status.error` | 显示 `events.error` |

**数据同步原则**：`src/events/query-bridge.ts` 收到 `service.*` / `monitor.*` 等推送后不直接用事件载荷拼装复杂前端实体，而是合批触发对应 TanStack Query 键的后台重读（配低频轮询兜底），确保复杂状态机始终以控制服务为唯一权威。

## 4. 交互式终端会话通道（`src/control/session.ts`）

容器与服务交互式终端基于同源 WebSocket 传输：首帧携带一次性确认令牌与契约指纹，后续双向收发 Base64 字节流与窗口行列变更（resize）事件；连接断开即视为会话结束，重连创建全新会话。前端终端屏幕模型由 `src/primitive/terminal/` 独立实现，支持备用屏、宽字符与常用 xterm 转义序列。
