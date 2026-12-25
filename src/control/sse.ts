/**
 * 可重连 SSE 引擎：三态协议帧（data / done / error）、EventSource 打开 / 指数退避 /
 * 永久错误停重连与 probe 致命错误判定的唯一实现。
 * events 与 telemetry 只做业务适配，不再各自复制重连状态机。
 */
import { ControlError } from "./transport";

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
 * 其余错误码（AIR-UNAVAILABLE / AIR-INTERRUPTED / AIR-SERVICE-FAILED / AIR-COMMAND-FAILED / AIR-INTERNAL）
 * 视为瞬态错误，按指数退避重连。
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
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed && typeof parsed === "object" && typeof parsed.code === "string" && parsed.code.length > 0) {
      return {
        code: parsed.code,
        detail: typeof parsed.detail === "string" ? parsed.detail : "",
        ...(typeof parsed.request_id === "string" && parsed.request_id.length > 0
          ? { request_id: parsed.request_id }
          : {}),
      };
    }
  } catch {
    // fall through to malformed payload fallback
  }
  return { code: "AIR-INTERNAL", detail: "err.detail.internal" };
}

/** EventSource 里这里用到的部分（测试里换成替身） */
export interface SseSourceLike {
  readonly readyState: number;
  onopen: ((e: Event) => void) | null;
  onmessage: ((e: MessageEvent<string>) => void) | null;
  onerror: ((e: Event) => void) | null;
  close(): void;
  addEventListener?(type: string, listener: (e: MessageEvent<string>) => void): void;
}

export interface SseBackoff {
  readonly initialMs: number;
  readonly maxMs: number;
}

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
 * 把探活抛出的 ControlError 映射为与 event: error 帧同构的载荷（ControlError → SseErrorPayload 的唯一映射）：
 * code 取信封错误码；信封缺失时 401 / 403 按控制服务的语义归为 AIR-DENIED，其余归为 AIR-INTERNAL；
 * detail 取契约文案键（没有信封时为空串）；request_id 仅在非空时带上。
 */
export function sseErrorPayloadFromControlError(err: ControlError): SseErrorPayload {
  const code = err.code ?? (err.status === 401 || err.status === 403 ? "AIR-DENIED" : "AIR-INTERNAL");
  return {
    code,
    detail: err.text?.key ?? "",
    ...(err.requestId ? { request_id: err.requestId } : {}),
  };
}

export type SseErrorTakeover = "closed-only" | "always";

export interface ReconnectingSseOptions {
  url: () => string;
  open?: (url: string) => SseSourceLike;
  probe?: () => Promise<unknown>;
  backoff?: SseBackoff;
  /** 命名 SSE 数据事件（如 "telemetry"）；缺省走 onmessage */
  eventName?: string;
  /**
   * closed-only：仅当 readyState 变为 CLOSED 时接管重连（浏览器 CONNECTING 自愈期间不干预）；
   * always：onerror 即关闭并按退避重建（遥测流）。
   */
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

const CLOSED = 2;

const DEFAULT_BACKOFF: SseBackoff = { initialMs: 1000, maxMs: 30_000 };

/**
 * 创建一份可重连 SSE 会话（严格三态协议）：
 * - 仅在收到显式 event: done 时视为正常结束并停止重连；
 * - 收到 event: error 时按错误码区分永久错误（停重连 + 透传错误）与瞬态错误（退避重连 + 透传错误）；
 * - 裸断开（未收到 done 或永久 error 的 onerror）一律视为意外断开并重连。
 */
export function createReconnectingSse(options: ReconnectingSseOptions): ReconnectingSse {
  const open = options.open ?? ((url: string) => new EventSource(url) as unknown as SseSourceLike);
  const backoff = options.backoff ?? DEFAULT_BACKOFF;
  const takeover: SseErrorTakeover = options.takeover ?? "always";

  let source: SseSourceLike | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let halted = false;
  let status: SseStatus = "connecting";
  let lastError: SseErrorPayload | null = null;
  /** 主动 close/reconnect 时递增，丢弃旧连接迟到的回调 */
  let generation = 0;

  const setStatus = (next: SseStatus) => {
    if (status === next) return;
    status = next;
    options.onStatus(next);
  };

  const clearTimer = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  const scheduleReconnect = () => {
    if (halted) return;
    const delay = Math.min(backoff.initialMs * 2 ** Math.min(Math.max(failures - 1, 0), 5), backoff.maxMs);
    clearTimer();
    const pending = setTimeout(() => {
      timer = undefined;
      if (!halted) connect();
    }, delay);
    timer = pending;

    if (!options.probe) return;
    const gen = generation;
    void options.probe().catch((err: unknown) => {
      // 只处理仍属于当前会话、且对应的退避仍在等待中的探活结果：
      // close()/reconnect() 递增 generation 并清掉 timer，退避到期触发重连也会清掉 timer。
      if (gen !== generation || timer !== pending || halted || !isFatalSseProbeError(err)) return;
      clearTimer();
      const payload = sseErrorPayloadFromControlError(err);
      lastError = payload;
      halted = true;
      setStatus("error");
      options.onError?.(payload);
    });
  };

  const connect = () => {
    if (source || halted) return;
    clearTimer();
    const gen = generation;
    let terminalHandled = false;
    setStatus(failures > 0 ? "reconnecting" : "connecting");
    const es = open(options.url());
    source = es;

    const handleDoneFrame = () => {
      if (gen !== generation || terminalHandled) return;
      terminalHandled = true;
      clearTimer();
      es.close();
      if (source === es) source = null;
      halted = true;
      setStatus("done");
      options.onDone?.();
    };

    const handleErrorFrame = (raw: string) => {
      if (gen !== generation || terminalHandled) return;
      terminalHandled = true;
      clearTimer();
      es.close();
      if (source === es) source = null;
      const payload = parseSseErrorPayload(raw);
      lastError = payload;
      options.onError?.(payload);
      if (isPermanentSseErrorCode(payload.code)) {
        halted = true;
        setStatus("error");
        return;
      }
      failures += 1;
      setStatus("reconnecting");
      scheduleReconnect();
    };

    const handleBareDisconnect = () => {
      if (gen !== generation || terminalHandled) return;
      // 致命 probe 已把会话停在 error 终态：旧连接迟到的 onerror 不得把状态改回 reconnecting。
      if (halted) return;
      if (takeover === "closed-only") {
        setStatus("reconnecting");
        if (es.readyState !== CLOSED || source !== es) return;
      }
      es.close();
      if (source === es) source = null;
      failures += 1;
      setStatus("reconnecting");
      scheduleReconnect();
    };

    es.onopen = () => {
      if (gen !== generation || terminalHandled) return;
      failures = 0;
      halted = false;
      lastError = null;
      setStatus("live");
    };

    const dataHandler = (m: MessageEvent<string>) => {
      if (gen !== generation || terminalHandled) return;
      if (typeof m.data === "string") options.onMessage(m.data);
    };
    if (options.eventName && typeof es.addEventListener === "function") {
      es.addEventListener(options.eventName, dataHandler);
    } else {
      es.onmessage = dataHandler;
    }

    if (typeof es.addEventListener === "function") {
      es.addEventListener("done", () => {
        handleDoneFrame();
      });
      es.addEventListener("error", (ev: MessageEvent<string>) => {
        if (ev && typeof ev.data === "string") {
          handleErrorFrame(ev.data);
        }
      });
    }

    es.onerror = (ev: Event) => {
      const maybeData = (ev as MessageEvent<unknown> | undefined)?.data;
      if (typeof maybeData === "string") {
        handleErrorFrame(maybeData);
        return;
      }
      handleBareDisconnect();
    };
  };

  return {
    ensureOpen() {
      if (halted) {
        halted = false;
        failures = 0;
        lastError = null;
      }
      if (!source && timer === undefined) connect();
    },
    close() {
      generation += 1;
      clearTimer();
      source?.close();
      source = null;
      failures = 0;
      halted = false;
      lastError = null;
      setStatus("connecting");
    },
    reconnect() {
      generation += 1;
      clearTimer();
      source?.close();
      source = null;
      failures = 0;
      halted = false;
      lastError = null;
      setStatus("connecting");
      connect();
    },
    isHalted: () => halted,
    lastError: () => lastError,
  };
}
