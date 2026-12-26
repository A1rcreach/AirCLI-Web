/**
 * 控制服务的运行时事件推送：GET /api/events（text/event-stream）。
 * 三态帧处理 / 重连 / 退避 / 永久错误与致命 probe 判定统一由 ./sse 引擎承担；
 * 本文件只解析 api.Event 与维护 seq 游标。
 */
import { fingerprint as contractFingerprint } from "../contract/catalog/fingerprint";
import {
  createReconnectingSse,
  type SseBackoff,
  type SseErrorPayload,
  type SseSourceLike,
  type SseStatus,
} from "./sse";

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

export type EventStreamStatus = SseStatus;

export interface EventStream {
  /** 订阅事件（同一个 seq 只送一次，重连补发的重复事件会被去掉） */
  subscribe(listener: (event: ControlEvent) => void): () => void;
  status(): EventStreamStatus;
  error(): SseErrorPayload | null;
  onStatus(listener: () => void): () => void;
  /** 主机切换后按当前 ?node= 重建连接 */
  reconnect(): void;
}

export type EventSourceLike = SseSourceLike;

export interface ControlEventStreamOptions {
  base?: string;
  fingerprint?: string;
  probe?: () => Promise<unknown>;
  node?: () => string | undefined;
  open?: (url: string) => SseSourceLike;
  backoff?: SseBackoff;
  onError?: (error: SseErrorPayload) => void;
}

export function createControlEventStream({
  base = "",
  fingerprint = contractFingerprint,
  probe,
  node,
  open,
  backoff,
  onError,
}: ControlEventStreamOptions = {}): EventStream {
  const listeners = new Set<(e: ControlEvent) => void>();
  const statusListeners = new Set<() => void>();
  let status: EventStreamStatus = "connecting";
  let lastSeq = 0;

  const setStatus = (next: EventStreamStatus) => {
    if (status === next) return;
    status = next;
    statusListeners.forEach((l) => l());
  };

  const url = () => {
    const n = node?.();
    return (
      base +
      "/api/events?contract=" +
      encodeURIComponent(fingerprint) +
      (lastSeq > 0 ? "&since=" + lastSeq : "") +
      (n ? "&node=" + encodeURIComponent(n) : "")
    );
  };

  const session = createReconnectingSse({
    url,
    open,
    probe,
    backoff,
    takeover: "closed-only",
    onStatus: setStatus,
    onError,
    onMessage: (raw) => {
      let e: ControlEvent;
      try {
        e = JSON.parse(raw) as ControlEvent;
      } catch {
        return;
      }
      if (typeof e.seq !== "number" || e.seq <= lastSeq) return;
      lastSeq = e.seq;
      listeners.forEach((l) => l(e));
    },
  });

  const stop = () => {
    session.close();
    lastSeq = 0;
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) session.ensureOpen();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop();
      };
    },
    status: () => status,
    error: () => session.lastError(),
    onStatus(listener) {
      statusListeners.add(listener);
      return () => void statusListeners.delete(listener);
    },
    reconnect() {
      if (listeners.size === 0) return;
      lastSeq = 0;
      session.reconnect();
    },
  };
}
