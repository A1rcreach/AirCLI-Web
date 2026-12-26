/**
 * 通用实时流状态机（RealtimeStreamActor<TFrame, TError>）：
 * - 判别联合 StreamStatus<TError>（idle / connecting / live / reconnecting / done / terminal-error）+ 穷尽 never 守卫；
 * - 统一 Generation Token + AbortController 对称拆解，彻底杜绝迟到回调 / 探活竞态 / 僵尸连接；
 * - 统一指数退避 + 抖动 + 页面可见性暂停/恢复 + 永久/瞬态错误分类；
 * - 最小结构化 EventSourcePort 端口，生产 EventSource 与单测替身满足完全一致的结构契约（零 as unknown as）。
 */

/** 浏览器原生 EventSource 与单测替身共享的最小结构端口（无需任何强制类型转换）。 */
export interface EventSourcePort {
  readonly readyState: number;
  onopen: ((ev: Event) => void) | null;
  onmessage: ((ev: MessageEvent) => void) | null;
  onerror: ((ev: Event) => void) | null;
  close(): void;
  addEventListener?(type: string, listener: (ev: Event) => void): void;
}

/** 判别联合实时流有限状态机（FSM）。 */
export type StreamStatus<TError> =
  | { readonly kind: "idle" }
  | { readonly kind: "connecting"; readonly attempt: number }
  | { readonly kind: "live" }
  | { readonly kind: "reconnecting"; readonly attempt: number; readonly nextRetryAt: number | null; readonly lastError: TError | null }
  | { readonly kind: "done" }
  | { readonly kind: "terminal-error"; readonly error: TError };

export interface StreamBackoff {
  readonly initialMs: number;
  readonly maxMs: number;
  /** 抖动比例 [0, 1)，默认 0（确定性退避）；开启后按 delay * (1 - jitterRatio + random() * jitterRatio) 散布重连峰值。 */
  readonly jitterRatio?: number;
  readonly random?: () => number;
}

export type StreamErrorTakeover = "closed-only" | "always";

export type StreamVisibilityPolicy = "always" | "pause-when-hidden";

export interface RealtimeStreamActorOptions<TFrame, TError> {
  readonly url: () => string;
  readonly open?: (url: string) => EventSourcePort;
  /** 可选探活钩子：收到 AbortSignal，在 stop()/reconnect()/dispose() 或退避到期时自动取消。 */
  readonly probe?: (signal: AbortSignal) => Promise<unknown>;
  readonly backoff?: StreamBackoff;
  /** 命名 SSE 数据事件（如 "telemetry"）；缺省走 onmessage。 */
  readonly eventName?: string;
  /**
   * closed-only：仅当 readyState === CLOSED(2) 时接管重连（浏览器 CONNECTING 自愈期间不干预）；
   * always：onerror 立即关闭并按退避重建。
   */
  readonly takeover?: StreamErrorTakeover;
  /**
   * always：后台页签保持连接（适合按需节流的遥测缓存）；
   * pause-when-hidden：页面隐藏时自动挂起连接，恢复可见时立即重连。
   */
  readonly visibilityPolicy?: StreamVisibilityPolicy;
  readonly decodeFrame: (raw: string) => TFrame | null;
  readonly decodeError: (raw: string) => TError;
  readonly isPermanentError: (error: TError) => boolean;
  readonly classifyProbeError?: (err: unknown) => TError | null;
  readonly onFrame: (frame: TFrame) => void;
  readonly onStatus?: (status: StreamStatus<TError>) => void;
  readonly onError?: (error: TError) => void;
  readonly onDone?: () => void;
}

export interface RealtimeStreamActor<TFrame, TError> {
  readonly _frameBrand?: TFrame;
  start(): void;
  stop(): void;
  reconnect(): void;
  dispose(): void;
  state(): StreamStatus<TError>;
  lastError(): TError | null;
  isHalted(): boolean;
  subscribeState(listener: (status: StreamStatus<TError>) => void): () => void;
}

const CLOSED = 2;
const DEFAULT_BACKOFF: StreamBackoff = { initialMs: 1_000, maxMs: 30_000 };

export function assertNeverStreamState(value: never): never {
  throw new Error(`Unhandled StreamStatus variant: ${JSON.stringify(value)}`);
}

function extractMessageData(ev: Event | undefined): string | null {
  if (!ev || !("data" in ev)) return null;
  const payload: unknown = ev.data;
  return typeof payload === "string" ? payload : null;
}

function computeBackoffDelay(backoff: StreamBackoff, failures: number): number {
  const exp = Math.min(Math.max(failures - 1, 0), 5);
  const raw = Math.min(backoff.initialMs * 2 ** exp, backoff.maxMs);
  const jitter = backoff.jitterRatio ?? 0;
  if (jitter <= 0) return raw;
  const clamped = Math.min(Math.max(jitter, 0), 0.99);
  const rand = backoff.random ? backoff.random() : Math.random();
  return Math.max(1, Math.round(raw * (1 - clamped + rand * clamped)));
}

function isDocumentHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

export function createRealtimeStreamActor<TFrame, TError>(
  options: RealtimeStreamActorOptions<TFrame, TError>,
): RealtimeStreamActor<TFrame, TError> {
  const open: (url: string) => EventSourcePort =
    options.open ?? ((url: string) => new EventSource(url));
  const backoff = options.backoff ?? DEFAULT_BACKOFF;
  const takeover: StreamErrorTakeover = options.takeover ?? "always";
  const visibilityPolicy: StreamVisibilityPolicy = options.visibilityPolicy ?? "always";

  let source: EventSourcePort | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let probeAbort: AbortController | null = null;
  let failures = 0;
  let desiredActive = false;
  let pausedByVisibility = false;
  let disposed = false;
  let generation = 0;
  let currentError: TError | null = null;
  let currentStatus: StreamStatus<TError> = { kind: "idle" };
  const stateListeners = new Set<(status: StreamStatus<TError>) => void>();

  const isTerminal = (st: StreamStatus<TError>): boolean => {
    switch (st.kind) {
      case "done":
      case "terminal-error":
        return true;
      case "idle":
      case "connecting":
      case "live":
      case "reconnecting":
        return false;
      default:
        return assertNeverStreamState(st);
    }
  };

  const transition = (next: StreamStatus<TError>) => {
    if (
      currentStatus.kind === next.kind &&
      currentStatus.kind !== "reconnecting" &&
      currentStatus.kind !== "connecting" &&
      currentStatus.kind !== "terminal-error"
    ) {
      return;
    }
    currentStatus = next;
    options.onStatus?.(next);
    stateListeners.forEach((l) => l(next));
  };

  const clearTimer = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  const abortProbe = () => {
    if (probeAbort) {
      probeAbort.abort();
      probeAbort = null;
    }
  };

  const teardownTransport = () => {
    generation += 1;
    clearTimer();
    abortProbe();
    if (source) {
      source.close();
      source = null;
    }
  };

  const scheduleReconnect = () => {
    if (isTerminal(currentStatus) || disposed || !desiredActive) return;
    if (visibilityPolicy === "pause-when-hidden" && isDocumentHidden()) {
      pausedByVisibility = true;
      return;
    }
    const delay = computeBackoffDelay(backoff, failures);
    clearTimer();
    abortProbe();
    transition({
      kind: "reconnecting",
      attempt: failures,
      nextRetryAt: Date.now() + delay,
      lastError: currentError,
    });
    const pending = setTimeout(() => {
      timer = undefined;
      abortProbe();
      if (!isTerminal(currentStatus) && !disposed && desiredActive) connect();
    }, delay);
    timer = pending;

    if (!options.probe || !options.classifyProbeError) return;
    const gen = generation;
    const controller = new AbortController();
    probeAbort = controller;
    const classify = options.classifyProbeError;
    void options.probe(controller.signal).catch((err: unknown) => {
      if (
        gen !== generation ||
        timer !== pending ||
        controller.signal.aborted ||
        isTerminal(currentStatus) ||
        disposed
      ) {
        return;
      }
      const fatalError = classify(err);
      if (fatalError === null) return;
      clearTimer();
      abortProbe();
      currentError = fatalError;
      transition({ kind: "terminal-error", error: fatalError });
      options.onError?.(fatalError);
    });
  };

  const connect = () => {
    if (source || isTerminal(currentStatus) || disposed || !desiredActive) return;
    if (visibilityPolicy === "pause-when-hidden" && isDocumentHidden()) {
      pausedByVisibility = true;
      return;
    }
    pausedByVisibility = false;
    clearTimer();
    abortProbe();
    const gen = generation;
    let terminalHandled = false;
    if (failures > 0) {
      transition({ kind: "reconnecting", attempt: failures, nextRetryAt: null, lastError: currentError });
    } else {
      transition({ kind: "connecting", attempt: 1 });
    }

    const es = open(options.url());
    source = es;

    const handleDoneFrame = () => {
      if (gen !== generation || terminalHandled) return;
      terminalHandled = true;
      clearTimer();
      abortProbe();
      es.close();
      if (source === es) source = null;
      transition({ kind: "done" });
      options.onDone?.();
    };

    const handleErrorFrame = (raw: string) => {
      if (gen !== generation || terminalHandled) return;
      terminalHandled = true;
      clearTimer();
      abortProbe();
      es.close();
      if (source === es) source = null;
      const err = options.decodeError(raw);
      currentError = err;
      options.onError?.(err);
      if (options.isPermanentError(err)) {
        transition({ kind: "terminal-error", error: err });
        return;
      }
      failures += 1;
      scheduleReconnect();
    };

    const handleBareDisconnect = () => {
      if (gen !== generation || terminalHandled) return;
      if (isTerminal(currentStatus)) return;
      if (takeover === "closed-only") {
        transition({ kind: "reconnecting", attempt: Math.max(failures, 1), nextRetryAt: null, lastError: currentError });
        if (es.readyState !== CLOSED || source !== es) return;
      }
      es.close();
      if (source === es) source = null;
      failures += 1;
      scheduleReconnect();
    };

    es.onopen = () => {
      if (gen !== generation || terminalHandled) return;
      failures = 0;
      currentError = null;
      transition({ kind: "live" });
    };

    const dataHandler = (ev: Event) => {
      if (gen !== generation || terminalHandled) return;
      const raw = extractMessageData(ev);
      if (raw === null) return;
      const decoded = options.decodeFrame(raw);
      if (decoded !== null) options.onFrame(decoded);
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
      es.addEventListener("error", (ev: Event) => {
        const raw = extractMessageData(ev);
        if (raw !== null) handleErrorFrame(raw);
      });
    }

    es.onerror = (ev: Event) => {
      const raw = extractMessageData(ev);
      if (raw !== null) {
        handleErrorFrame(raw);
        return;
      }
      handleBareDisconnect();
    };
  };

  const onVisibilityChange = () => {
    if (visibilityPolicy !== "pause-when-hidden" || disposed || !desiredActive) return;
    if (isDocumentHidden()) {
      if (!isTerminal(currentStatus)) {
        pausedByVisibility = true;
        teardownTransport();
        transition({ kind: "idle" });
      }
    } else if (pausedByVisibility && !isTerminal(currentStatus)) {
      pausedByVisibility = false;
      failures = 0;
      connect();
    }
  };

  if (visibilityPolicy === "pause-when-hidden" && typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  return {
    start() {
      if (disposed) return;
      desiredActive = true;
      if (isTerminal(currentStatus)) {
        failures = 0;
        currentError = null;
        transition({ kind: "idle" });
      }
      if (!source && timer === undefined) connect();
    },
    stop() {
      desiredActive = false;
      pausedByVisibility = false;
      teardownTransport();
      failures = 0;
      currentError = null;
      transition({ kind: "idle" });
    },
    reconnect() {
      if (disposed) return;
      desiredActive = true;
      pausedByVisibility = false;
      teardownTransport();
      failures = 0;
      currentError = null;
      transition({ kind: "connecting", attempt: 1 });
      connect();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      desiredActive = false;
      pausedByVisibility = false;
      teardownTransport();
      if (visibilityPolicy === "pause-when-hidden" && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
      stateListeners.clear();
    },
    state: () => currentStatus,
    lastError: () => currentError,
    isHalted: () => isTerminal(currentStatus),
    subscribeState(listener) {
      stateListeners.add(listener);
      return () => {
        stateListeners.delete(listener);
      };
    },
  };
}
