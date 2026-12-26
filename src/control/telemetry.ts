/**
 * Sentinel 实时遥测流（GET /api/nodes/telemetry/stream，SSE）：
 * 后端经 air-kit/go/authz 鉴权与 FieldSet 裁剪后推送 NodeTelemetrySnapshot（事件名 telemetry）。
 * 连接、退避、Generation Token 与探活竞态收口全部由通用 RealtimeStreamActor 驱动；本文件只维护类型化帧解码、快照缓存与可见性通知节流。
 */
import { fingerprint } from "../contract/catalog/fingerprint";
import type { NodeTelemetrySnapshot, TelemetrySeriesPoint } from "../contract/contract";
import {
  createRealtimeStreamActor,
  type EventSourcePort,
} from "./realtime-stream-actor";
import {
  isFatalSseProbeError,
  isPermanentSseErrorCode,
  parseSseErrorPayload,
  sseErrorPayloadFromControlError,
  streamStatusToSseStatus,
  type SseErrorPayload,
  type SseStatus,
} from "./sse";

export type TelemetrySourceFactory = (url: string) => EventSourcePort;

export interface TelemetryStreamOptions {
  url?: string;
  maxPoints?: number;
  factory?: TelemetrySourceFactory;
  probe?: () => Promise<unknown>;
  baseDelayMs?: number;
  maxDelayMs?: number;
  onError?: (error: SseErrorPayload) => void;
}

export interface TelemetryStream {
  seed(snapshots: readonly NodeTelemetrySnapshot[]): void;
  latestAll(): readonly NodeTelemetrySnapshot[];
  latest(nodeId: string): NodeTelemetrySnapshot | undefined;
  series(nodeId: string): readonly TelemetrySeriesPoint[];
  subscribeAll(listener: () => void): () => void;
  subscribeNode(nodeId: string, listener: () => void): () => void;
  subscribeStatus(listener: () => void): () => void;
  status(): SseStatus;
  error(): SseErrorPayload | null;
  /** 清空内存里的最新快照与序列并通知订阅者（登出 / 会话失效时调用，连接与订阅关系不变） */
  clear(): void;
  close(): void;
}

const DEFAULT_URL = "/api/nodes/telemetry/stream";
const DEFAULT_MAX_POINTS = 450; // 15 分钟 @ 2s
const DEFAULT_BASE_DELAY_MS = 1_500;
const DEFAULT_MAX_DELAY_MS = 30_000;
const EMPTY_SERIES: readonly TelemetrySeriesPoint[] = [];

function isTelemetrySnapshot(value: unknown): value is NodeTelemetrySnapshot {
  return value !== null && typeof value === "object" && "node_id" in value;
}

function decodeTelemetrySnapshots(raw: string): readonly NodeTelemetrySnapshot[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (Array.isArray(parsed)) {
    const items = parsed.filter(isTelemetrySnapshot);
    return items.length > 0 ? items : null;
  }
  return isTelemetrySnapshot(parsed) ? [parsed] : null;
}

export function snapshotToSeriesPoint(s: NodeTelemetrySnapshot): TelemetrySeriesPoint {
  return {
    ts: s.ts,
    sample_count: 1,
    ...(s.cpu_percent !== undefined ? { cpu_avg: s.cpu_percent, cpu_max: s.cpu_percent } : {}),
    ...(s.cpu_iowait_pct !== undefined ? { cpu_iowait_avg: s.cpu_iowait_pct } : {}),
    ...(s.cpu_steal_pct !== undefined ? { cpu_steal_avg: s.cpu_steal_pct } : {}),
    ...(s.load1 !== undefined ? { load1_avg: s.load1, load1_max: s.load1 } : {}),
    ...(s.mem_used_bytes !== undefined ? { mem_used_avg: s.mem_used_bytes, mem_used_max: s.mem_used_bytes } : {}),
    ...(s.mem_total_bytes !== undefined ? { mem_total: s.mem_total_bytes } : {}),
    ...(s.swap_used_bytes !== undefined ? { swap_used_max: s.swap_used_bytes } : {}),
    ...(s.swap_total_bytes !== undefined ? { swap_total: s.swap_total_bytes } : {}),
    ...(s.disk_used_bytes !== undefined ? { disk_used_max: s.disk_used_bytes } : {}),
    ...(s.disk_total_bytes !== undefined ? { disk_total: s.disk_total_bytes } : {}),
    ...(s.disk_io_util_pct !== undefined ? { disk_io_util_avg: s.disk_io_util_pct } : {}),
    ...(s.disk_read_bps !== undefined ? { disk_read_bps_avg: s.disk_read_bps } : {}),
    ...(s.disk_write_bps !== undefined ? { disk_write_bps_avg: s.disk_write_bps } : {}),
    ...(s.net_rx_bps !== undefined ? { net_rx_bps_avg: s.net_rx_bps, net_rx_bps_max: s.net_rx_bps } : {}),
    ...(s.net_tx_bps !== undefined ? { net_tx_bps_avg: s.net_tx_bps, net_tx_bps_max: s.net_tx_bps } : {}),
    ...(s.tcp_established !== undefined ? { tcp_estab_max: s.tcp_established } : {}),
    ...(s.psi_cpu_some !== undefined ? { psi_cpu_avg: s.psi_cpu_some } : {}),
    ...(s.psi_io_some !== undefined ? { psi_io_avg: s.psi_io_some } : {}),
  };
}

export function createTelemetryStream(options: TelemetryStreamOptions = {}): TelemetryStream {
  const baseUrl = options.url ?? DEFAULT_URL;
  const streamUrl = `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}contract=${encodeURIComponent(fingerprint)}`;
  const maxPoints = options.maxPoints ?? DEFAULT_MAX_POINTS;
  const factory: TelemetrySourceFactory =
    options.factory ?? ((u) => new EventSource(u, { withCredentials: true }));

  const latestByNode = new Map<string, NodeTelemetrySnapshot>();
  const seriesByNode = new Map<string, TelemetrySeriesPoint[]>();
  const allListeners = new Set<() => void>();
  const nodeListeners = new Map<string, Set<() => void>>();
  const statusListeners = new Set<() => void>();
  let latestSnapshot: NodeTelemetrySnapshot[] = [];
  let status: SseStatus = "connecting";
  let dirtyWhileHidden = false;
  const dirtyNodesWhileHidden = new Set<string>();

  const isHidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";

  const setStatus = (next: SseStatus) => {
    if (status === next) return;
    status = next;
    statusListeners.forEach((l) => l());
  };

  const rebuildLatest = () => {
    latestSnapshot = [...latestByNode.values()].sort((a, b) => a.node_id.localeCompare(b.node_id));
  };

  const flushHiddenNotifications = () => {
    if (!dirtyWhileHidden) return;
    dirtyWhileHidden = false;
    const nodes = [...dirtyNodesWhileHidden];
    dirtyNodesWhileHidden.clear();
    for (const id of nodes) {
      nodeListeners.get(id)?.forEach((l) => l());
    }
    allListeners.forEach((l) => l());
  };

  const onVisibilityChange = () => {
    if (!isHidden()) flushHiddenNotifications();
  };
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  const pushSnapshot = (snap: NodeTelemetrySnapshot, notify = true) => {
    const prev = latestByNode.get(snap.node_id);
    if (prev && snap.ts < prev.ts) return;
    latestByNode.set(snap.node_id, snap);

    const pt = snapshotToSeriesPoint(snap);
    const existing = seriesByNode.get(snap.node_id) ?? [];
    const last = existing[existing.length - 1];
    let next: TelemetrySeriesPoint[];
    if (last && last.ts === pt.ts) {
      next = [...existing.slice(0, -1), pt];
    } else if (last && pt.ts < last.ts) {
      next = existing;
    } else {
      const appended = [...existing, pt];
      next = appended.length > maxPoints ? appended.slice(appended.length - maxPoints) : appended;
    }
    seriesByNode.set(snap.node_id, next);
    rebuildLatest();

    if (notify) {
      if (isHidden()) {
        dirtyWhileHidden = true;
        dirtyNodesWhileHidden.add(snap.node_id);
      } else {
        nodeListeners.get(snap.node_id)?.forEach((l) => l());
        allListeners.forEach((l) => l());
      }
    }
  };

  const hasSubscribers = () => {
    if (allListeners.size > 0) return true;
    for (const set of nodeListeners.values()) {
      if (set.size > 0) return true;
    }
    return false;
  };

  const open: TelemetrySourceFactory =
    typeof EventSource === "undefined" && !options.factory
      ? () => {
          throw new Error("EventSource unavailable");
        }
      : factory;

  const actor = createRealtimeStreamActor<readonly NodeTelemetrySnapshot[], SseErrorPayload>({
    url: () => streamUrl,
    open,
    probe: options.probe ? (() => { const runProbe = options.probe; return () => runProbe(); })() : undefined,
    backoff: {
      initialMs: options.baseDelayMs ?? DEFAULT_BASE_DELAY_MS,
      maxMs: options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS,
    },
    eventName: "telemetry",
    takeover: "always",
    decodeFrame: decodeTelemetrySnapshots,
    decodeError: parseSseErrorPayload,
    isPermanentError: (err) => isPermanentSseErrorCode(err.code),
    classifyProbeError: (err) => (isFatalSseProbeError(err) ? sseErrorPayloadFromControlError(err) : null),
    onFrame: (snapshots) => {
      for (const item of snapshots) pushSnapshot(item);
    },
    onStatus: (st) => setStatus(streamStatusToSseStatus(st)),
    onError: options.onError,
  });

  const ensureConnected = () => {
    if (typeof EventSource === "undefined" && !options.factory) return;
    if (!hasSubscribers()) return;
    actor.start();
  };

  const maybeDisconnect = () => {
    if (hasSubscribers()) return;
    actor.stop();
  };

  return {
    seed(snapshots) {
      const touched = new Set<string>();
      for (const s of snapshots) {
        pushSnapshot(s, false);
        touched.add(s.node_id);
      }
      touched.forEach((id) => nodeListeners.get(id)?.forEach((l) => l()));
      if (touched.size > 0) allListeners.forEach((l) => l());
    },

    latestAll() {
      return latestSnapshot;
    },

    latest(nodeId) {
      return latestByNode.get(nodeId);
    },

    series(nodeId) {
      return seriesByNode.get(nodeId) ?? EMPTY_SERIES;
    },

    subscribeAll(listener) {
      allListeners.add(listener);
      ensureConnected();
      return () => {
        allListeners.delete(listener);
        maybeDisconnect();
      };
    },

    subscribeNode(nodeId, listener) {
      let set = nodeListeners.get(nodeId);
      if (!set) {
        set = new Set();
        nodeListeners.set(nodeId, set);
      }
      set.add(listener);
      ensureConnected();
      return () => {
        set?.delete(listener);
        if (set?.size === 0) nodeListeners.delete(nodeId);
        maybeDisconnect();
      };
    },

    subscribeStatus(listener) {
      statusListeners.add(listener);
      return () => {
        statusListeners.delete(listener);
      };
    },

    status() {
      return status;
    },

    error() {
      return actor.lastError();
    },

    clear() {
      const nodes = new Set([...latestByNode.keys(), ...seriesByNode.keys()]);
      latestByNode.clear();
      seriesByNode.clear();
      latestSnapshot = [];
      dirtyWhileHidden = false;
      dirtyNodesWhileHidden.clear();
      if (nodes.size === 0) return;
      nodes.forEach((id) => nodeListeners.get(id)?.forEach((l) => l()));
      allListeners.forEach((l) => l());
    },

    close() {
      allListeners.clear();
      nodeListeners.clear();
      statusListeners.clear();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
      actor.dispose();
    },
  };
}
