/**
 * 可重连 SSE 引擎：EventSource 打开 / 指数退避 / probe 致命错误判定的唯一实现。
 * events 与 telemetry 只做业务适配，不再各自复制重连状态机。
 */
import { ControlError } from "./transport";

/** connecting：还没打开过；live：打开着；reconnecting：断了，正在重连 */
export type SseStatus = "connecting" | "live" | "reconnecting";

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
export function isFatalSseProbeError(err: unknown): boolean {
  return (
    err instanceof ControlError &&
    (err.status === 401 || err.status === 403 || err.code === "AIR-DENIED" || err.contractMismatch)
  );
}

export type SseErrorTakeover = "closed-only" | "always";

export interface ReconnectingSseOptions {
  url: () => string;
  open?: (url: string) => SseSourceLike;
  probe?: () => Promise<unknown>;
  backoff?: SseBackoff;
  /** 命名 SSE 事件（如 "telemetry"）；缺省走 onmessage */
  eventName?: string;
  /**
   * closed-only：仅当 readyState 变为 CLOSED 时接管重连（浏览器 CONNECTING 自愈期间不干预）；
   * always：onerror 即关闭并按退避重建（遥测流）。
   */
  takeover?: SseErrorTakeover;
  onMessage: (data: string) => void;
  onStatus: (status: SseStatus) => void;
}

export interface ReconnectingSse {
  ensureOpen(): void;
  close(): void;
  reconnect(): void;
  isHalted(): boolean;
}

const CLOSED = 2;

const DEFAULT_BACKOFF: SseBackoff = { initialMs: 1000, maxMs: 30_000 };

/**
 * 创建一份可重连 SSE 会话。致命 probe 错误会 halt，直到显式 reconnect()/ensureOpen() 新周期。
 * 引用计数由调用方管理：无订阅者时调用 close()。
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
  /** 主动 close/reconnect 时递增，丢弃旧连接迟到的 onerror */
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

  const attachMessage = (es: SseSourceLike) => {
    const handler = (m: MessageEvent<string>) => {
      if (typeof m.data === "string") options.onMessage(m.data);
    };
    if (options.eventName && typeof es.addEventListener === "function") {
      es.addEventListener(options.eventName, handler);
    } else {
      es.onmessage = handler;
    }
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
    void options.probe().catch((err: unknown) => {
      if (isFatalSseProbeError(err) && timer === pending) {
        clearTimer();
        halted = true;
      }
    });
  };

  const connect = () => {
    if (source || halted) return;
    clearTimer();
    const gen = generation;
    setStatus(failures > 0 ? "reconnecting" : "connecting");
    const es = open(options.url());
    source = es;
    es.onopen = () => {
      if (gen !== generation) return;
      failures = 0;
      halted = false;
      setStatus("live");
    };
    attachMessage(es);
    es.onerror = () => {
      if (gen !== generation) return;
      if (takeover === "closed-only") {
        setStatus("reconnecting");
        if (es.readyState !== CLOSED || source !== es) return;
      }
      es.close();
      if (source === es) source = null;
      if (halted) {
        setStatus("reconnecting");
        return;
      }
      failures += 1;
      setStatus("reconnecting");
      scheduleReconnect();
    };
  };

  return {
    ensureOpen() {
      if (halted) {
        halted = false;
        failures = 0;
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
      setStatus("connecting");
    },
    reconnect() {
      generation += 1;
      clearTimer();
      source?.close();
      source = null;
      failures = 0;
      halted = false;
      setStatus("connecting");
      connect();
    },
    isHalted: () => halted,
  };
}
