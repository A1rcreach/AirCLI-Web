/**
 * 控制服务的运行时事件推送：GET /api/events（text/event-stream），网页里 EventSource 的唯一封装（页面里不直接 new）。
 * 后端一条消息一个事件：id 是 seq，data 是 api.Event 的 JSON；EventSource 带不了请求头，契约指纹走 ?contract=；
 * 断线续传用 Last-Event-ID（浏览器自己重连时自动带），我们自己重建连接时用 ?since=<最后一个 seq>，后端最多补 1000 条；空闲时每 25 秒一行注释保活。
 * 流打开之前的拒绝（未登录 401、契约不一致 409……）照常是 JSON 信封，但 EventSource 看不到状态码：
 * 连接被拒（readyState 变 CLOSED）时，我们用一个轻量的读 op 探一下（probe），让会话和契约守卫按它们平常的路径处理 401、AIR-CONTRACT，然后按退避重连。
 * 流在第一个订阅者出现时打开，最后一个订阅者走了就关。
 */
import { fingerprint as contractFingerprint } from "../contract/contract";
import { ControlError } from "./transport";

/** api.Event：运行时事件（subject 是对象名，例如服务名；data 是 kind 自己约定的 JSON 文本） */
export interface ControlEvent {
  seq: number;
  ts: number;
  /** 事件出自哪一侧：agent（主机代理）或 control（控制服务） */
  source?: string;
  kind: string;
  subject: string;
  data: string;
}

/** connecting：还没打开过；live：打开着；reconnecting：断了，正在重连 */
export type EventStreamStatus = "connecting" | "live" | "reconnecting";

export interface EventStream {
  /** 订阅事件（同一个 seq 只送一次，重连补发的重复事件会被去掉） */
  subscribe(listener: (event: ControlEvent) => void): () => void;
  /** 连接状态；onStatus 和 status 配合 useSyncExternalStore */
  status(): EventStreamStatus;
  onStatus(listener: () => void): () => void;
  /** 主机切换后按当前 ?node= 重建连接 */
  reconnect(): void;
}

/** EventSource 里这里用到的部分（测试里换成替身） */
export interface EventSourceLike {
  readonly readyState: number;
  onopen: ((e: Event) => void) | null;
  onmessage: ((e: MessageEvent<string>) => void) | null;
  onerror: ((e: Event) => void) | null;
  close(): void;
}

export interface ControlEventStreamOptions {
  base?: string;
  fingerprint?: string;
  /** 连接被拒后探一下控制服务（走 transport，会话与契约守卫据此处理 401 和 AIR-CONTRACT）；失败不影响重连 */
  probe?: () => Promise<unknown>;
  /** 当前主机工作区的节点；写入 GET /api/events?node= */
  node?: () => string | undefined;
  open?: (url: string) => EventSourceLike;
  /** 重连的退避：第 n 次失败后等 min(initial * 2^(n-1), max) 毫秒 */
  backoff?: { initialMs: number; maxMs: number };
}

const CLOSED = 2;

export function createControlEventStream({ base = "", fingerprint = contractFingerprint, probe, node, open = (url) => new EventSource(url), backoff = { initialMs: 1000, maxMs: 30_000 } }: ControlEventStreamOptions = {}): EventStream {
  const listeners = new Set<(e: ControlEvent) => void>();
  const statusListeners = new Set<() => void>();
  let status: EventStreamStatus = "connecting";
  let source: EventSourceLike | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastSeq = 0;
  let failures = 0;

  const setStatus = (next: EventStreamStatus) => {
    if (status === next) return;
    status = next;
    statusListeners.forEach((l) => l());
  };
  const url = () => {
    const n = node?.();
    return base + "/api/events?contract=" + encodeURIComponent(fingerprint) + (lastSeq > 0 ? "&since=" + lastSeq : "") + (n ? "&node=" + encodeURIComponent(n) : "");
  };

  const isFatalProbeError = (err: unknown) => err instanceof ControlError && (err.status === 401 || err.contractMismatch);

  const connect = () => {
    timer = undefined;
    const es = open(url());
    source = es;
    es.onopen = () => {
      failures = 0;
      setStatus("live");
    };
    es.onmessage = (m) => {
      let e: ControlEvent;
      try {
        e = JSON.parse(m.data) as ControlEvent;
      } catch {
        return;
      }
      if (typeof e.seq !== "number" || e.seq <= lastSeq) return;
      lastSeq = e.seq;
      listeners.forEach((l) => l(e));
    };
    es.onerror = () => {
      setStatus("reconnecting");
      // CONNECTING：连接断了，浏览器自己带 Last-Event-ID 重连；CLOSED：被拒（或浏览器放弃），由我们按退避重建
      if (es.readyState !== CLOSED || source !== es) return;
      es.close();
      source = null;
      failures += 1;
      const pending = setTimeout(connect, Math.min(backoff.initialMs * 2 ** (failures - 1), backoff.maxMs));
      timer = pending;
      void probe?.().catch((err: unknown) => {
        if (isFatalProbeError(err) && timer === pending) {
          clearTimeout(pending);
          timer = undefined;
        }
      });
    };
  };

  const stop = () => {
    clearTimeout(timer);
    timer = undefined;
    source?.close();
    source = null;
    failures = 0;
    lastSeq = 0; // 下次是全新的流，从下一个事件开始
    setStatus("connecting");
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1 && !source && timer === undefined) connect();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop();
      };
    },
    status: () => status,
    onStatus(listener) {
      statusListeners.add(listener);
      return () => void statusListeners.delete(listener);
    },
    reconnect() {
      if (listeners.size === 0) return;
      clearTimeout(timer);
      timer = undefined;
      source?.close();
      source = null;
      failures = 0;
      lastSeq = 0;
      setStatus("connecting");
      connect();
    },
  };
}
