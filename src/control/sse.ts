/**
 * SSE 协议编解码与适配层：
 * - 单一真相源：三态协议帧（data / done / error）、永久错误码集合、probe 致命错误分类；
 * - 运行时连接、重连退避、Generation Token 与 AbortController 拆解全部委托给 RealtimeStreamActor。
 */
import { ControlError } from "./transport";
import {
  assertNeverStreamState,
  createRealtimeStreamActor,
  type EventSourcePort,
  type StreamBackoff,
  type StreamErrorTakeover,
  type StreamStatus,
} from "./realtime-stream-actor";

/**
 * connecting：还没打开过；
 * live：打开着；
 * reconnecting：裸断开或瞬态错误，正在按退避重连；
 * done：收到协议层 event: done，正常结束不再重连；
 * error：收到永久性 event: error 或致命 probe 错误，停止重连。
 */
export type SseStatus = "connecting" | "live" | "reconnecting" | "done" | "error";

/** 后端 event: error 帧的结构化载荷（与 CTL server.ErrorFramePayload 严格对齐） */
export interface SseErrorPayload {
  readonly code: string;
  readonly detail: string;
  readonly request_id?: string;
}

/** 强类型三态 SSE 协议帧 */
export type SseFrame<T> =
  | { readonly kind: "data"; readonly data: T }
  | { readonly kind: "done" }
  | { readonly kind: "error"; readonly error: SseErrorPayload };

/**
 * 永久性 SSE 错误码集合（单一真相源，与 CTL internal/api/wire.go 对齐）：
 * 收到以下错误码时用相同请求/凭据重连不会成功，必须立即停止重连并透传结构化错误。
 * 其余错误码视为瞬态错误，按指数退避重连。
 */
export const PERMANENT_SSE_ERROR_CODES: ReadonlySet<string> = new Set([
  "AIR-DENIED",
  "AIR-NOT-FOUND",
  "AIR-INVALID",
  "AIR-CONFLICT",
  "AIR-CONTRACT",
  "AIR-UNSUPPORTED",
  "AIR-SAFETY-CHECK",
]);

export function isPermanentSseErrorCode(code: string): boolean {
  return PERMANENT_SSE_ERROR_CODES.has(code);
}

/** 解析 event: error 帧的 JSON 载荷；畸形载荷按内部瞬态错误兜底 */
export function parseSseErrorPayload(raw: string): SseErrorPayload {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && "code" in parsed && typeof parsed.code === "string" && parsed.code.length > 0) {
      const detail = "detail" in parsed && typeof parsed.detail === "string" ? parsed.detail : "";
      const requestId =
        "request_id" in parsed && typeof parsed.request_id === "string" && parsed.request_id.length > 0
          ? parsed.request_id
          : undefined;
      return {
        code: parsed.code,
        detail,
        ...(requestId ? { request_id: requestId } : {}),
      };
    }
  } catch {
    // fall through to malformed payload fallback
  }
  return { code: "AIR-INTERNAL", detail: "err.detail.internal" };
}

/** EventSource 结构端口别名（与 EventSourcePort 同一契约，零强制类型转换）。 */
export type SseSourceLike = EventSourcePort;

export type SseBackoff = StreamBackoff;

export type SseErrorTakeover = StreamErrorTakeover;

/**
 * 探活失败后应停止重连的致命错误集合（单一真相源）：
 * 401 未登录、403 / AIR-DENIED 权限拒绝、契约指纹不一致（AIR-CONTRACT）。
 */
export function isFatalSseProbeError(err: unknown): err is ControlError {
  return (
    err instanceof ControlError &&
    (err.status === 401 || err.status === 403 || err.code === "AIR-DENIED" || err.contractMismatch)
  );
}

/**
 * 把探活抛出的 ControlError 映射为与 event: error 帧同构的载荷（ControlError → SseErrorPayload 的唯一映射）。
 */
export function sseErrorPayloadFromControlError(err: ControlError): SseErrorPayload {
  const code = err.code ?? (err.status === 401 || err.status === 403 ? "AIR-DENIED" : "AIR-INTERNAL");
  return {
    code,
    detail: err.text?.key ?? "",
    ...(err.requestId ? { request_id: err.requestId } : {}),
  };
}

/** 判别联合 StreamStatus<SseErrorPayload> 到外部 SseStatus 的穷尽投影。 */
export function streamStatusToSseStatus(status: StreamStatus<SseErrorPayload>): SseStatus {
  switch (status.kind) {
    case "idle":
    case "connecting":
      return "connecting";
    case "live":
      return "live";
    case "reconnecting":
      return "reconnecting";
    case "done":
      return "done";
    case "terminal-error":
      return "error";
    default:
      return assertNeverStreamState(status);
  }
}

export interface ReconnectingSseOptions {
  url: () => string;
  open?: (url: string) => EventSourcePort;
  probe?: () => Promise<unknown>;
  backoff?: SseBackoff;
  /** 命名 SSE 数据事件（如 "telemetry"）；缺省走 onmessage */
  eventName?: string;
  takeover?: SseErrorTakeover;
  onMessage: (data: string) => void;
  onStatus: (status: SseStatus) => void;
  onError?: (error: SseErrorPayload) => void;
  onDone?: () => void;
}

export interface ReconnectingSse {
  ensureOpen(): void;
  close(): void;
  reconnect(): void;
  isHalted(): boolean;
  lastError(): SseErrorPayload | null;
}

/** 创建一份可重连 SSE 会话：底层由通用 RealtimeStreamActor<string, SseErrorPayload> 驱动。 */
export function createReconnectingSse(options: ReconnectingSseOptions): ReconnectingSse {
  let emittedStatus: SseStatus = "connecting";
  const emitStatus = (next: SseStatus) => {
    if (emittedStatus === next) return;
    emittedStatus = next;
    options.onStatus(next);
  };

  const actor = createRealtimeStreamActor<string, SseErrorPayload>({
    url: options.url,
    open: options.open,
    probe: options.probe ? (() => { const runProbe = options.probe; return () => runProbe(); })() : undefined,
    backoff: options.backoff,
    eventName: options.eventName,
    takeover: options.takeover,
    decodeFrame: (raw) => raw,
    decodeError: parseSseErrorPayload,
    isPermanentError: (err) => isPermanentSseErrorCode(err.code),
    classifyProbeError: (err) => (isFatalSseProbeError(err) ? sseErrorPayloadFromControlError(err) : null),
    onFrame: options.onMessage,
    onStatus: (st) => emitStatus(streamStatusToSseStatus(st)),
    onError: options.onError,
    onDone: options.onDone,
  });

  return {
    ensureOpen: () => actor.start(),
    close: () => actor.stop(),
    reconnect: () => actor.reconnect(),
    isHalted: () => actor.isHalted(),
    lastError: () => actor.lastError(),
  };
}
