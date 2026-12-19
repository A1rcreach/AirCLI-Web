/**
 * 宿主机实时遥测流：GET /api/nodes/telemetry/stream（text/event-stream）。
 * 后端每 2 秒推送一次各在线节点的 NodeTelemetrySample（事件名 `telemetry`）。
 * 采用按节点分桶的 450 点定长环形缓存（约 15 分钟）+ 精确订阅，避免高频帧触发整棵 React 树重渲染。
 */
import type { NodeTelemetrySample } from "../contract/contract";
import type { EventSourceLike, EventStreamStatus } from "./events";
import { ControlError } from "./transport";

export interface TelemetrySourceLike extends EventSourceLike {
  addEventListener?(type: string, listener: (e: MessageEvent<string>) => void): void;
  removeEventListener?(type: string, listener: (e: MessageEvent<string>) => void): void;
}

export interface TelemetryStreamOptions {
  base?: string;
  /** 连接被拒后探一下控制服务（401 或契约不一致时停止继续重连） */
  probe?: () => Promise<unknown>;
  open?: (url: string) => TelemetrySourceLike;
  backoff?: { initialMs: number; maxMs: number };
  maxPoints?: number;
}

export interface TelemetryStream {
  /** 写入初始种子（如首次拉取 node.telemetry.latest / series 的历史点） */
  seed(samples: readonly NodeTelemetrySample[]): void;
  /** 读取所有节点最新一条样本 */
  latestAll(): readonly NodeTelemetrySample[];
  /** 读取指定节点的最新样本 */
  latest(nodeId: string): NodeTelemetrySample | undefined;
  /** 读取指定节点的环形缓存序列 */
  series(nodeId: string): readonly NodeTelemetrySample[];
  /** 订阅指定节点的更新（用于 useSyncExternalStore） */
  subscribeNode(nodeId: string, listener: () => void): () => void;
  /** 订阅全集群最新样本变化（用于总览与节点矩阵） */
  subscribeAll(listener: () => void): () => void;
  status(): EventStreamStatus;
  onStatus(listener: () => void): () => void;
}

const CLOSED = 2;
const DEFAULT_MAX_POINTS = 450;

export function createTelemetryStream({
  base = "",
  probe,
  open = (url) => new EventSource(url),
  backoff = { initialMs: 1500, maxMs: 30_000 },
  maxPoints = DEFAULT_MAX_POINTS,
}: TelemetryStreamOptions = {}): TelemetryStream {
  const buckets = new Map<string, NodeTelemetrySample[]>();
  const nodeListeners = new Map<string, Set<() => void>>();
  const allListeners = new Set<() => void>();
  const statusListeners = new Set<() => void>();
  let latestSnapshot: NodeTelemetrySample[] = [];
  let status: EventStreamStatus = "connecting";
  let source: TelemetrySourceLike | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;

  const setStatus = (next: EventStreamStatus) => {
    if (status === next) return;
    status = next;
    statusListeners.forEach((l) => l());
  };

  const rebuildLatest = () => {
    latestSnapshot = [...buckets.values()]
      .map((arr) => arr[arr.length - 1])
      .filter((s): s is NodeTelemetrySample => Boolean(s))
      .sort((a, b) => a.node_id.localeCompare(b.node_id));
  };

  const pushSample = (sample: NodeTelemetrySample, notify = true) => {
    const existing = buckets.get(sample.node_id) ?? [];
    const last = existing[existing.length - 1];
    let next: NodeTelemetrySample[];
    if (last && last.ts === sample.ts) {
      next = [...existing.slice(0, -1), sample];
    } else if (last && sample.ts < last.ts) {
      return;
    } else {
      const appended = [...existing, sample];
      next = appended.length > maxPoints ? appended.slice(appended.length - maxPoints) : appended;
    }
    buckets.set(sample.node_id, next);
    rebuildLatest();
    if (notify) {
      nodeListeners.get(sample.node_id)?.forEach((l) => l());
      allListeners.forEach((l) => l());
    }
  };

  const hasSubscribers = () => {
    if (allListeners.size > 0) return true;
    for (const set of nodeListeners.values()) {
      if (set.size > 0) return true;
    }
    return false;
  };

  const handleMessage = (raw: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item === "object" && "node_id" in item) {
          pushSample(item as NodeTelemetrySample);
        }
      }
    } else if (parsed && typeof parsed === "object" && "node_id" in parsed) {
      pushSample(parsed as NodeTelemetrySample);
    }
  };

  const connect = () => {
    timer = undefined;
    const es = open(base + "/api/nodes/telemetry/stream");
    source = es;
    es.onopen = () => {
      failures = 0;
      setStatus("live");
    };
    const onTelemetry = (m: MessageEvent<string>) => handleMessage(m.data);
    es.addEventListener?.("telemetry", onTelemetry);
    es.onmessage = onTelemetry;
    es.onerror = () => {
      setStatus("reconnecting");
      if (es.readyState !== CLOSED || source !== es) return;
      es.removeEventListener?.("telemetry", onTelemetry);
      es.close();
      source = null;
      failures += 1;
      const pending = setTimeout(connect, Math.min(backoff.initialMs * 2 ** (failures - 1), backoff.maxMs));
      timer = pending;
      void probe?.().catch((err: unknown) => {
        if (err instanceof ControlError && (err.status === 401 || err.contractMismatch) && timer === pending) {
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
    setStatus("connecting");
  };

  const ensureConnected = () => {
    if (hasSubscribers() && !source && timer === undefined) connect();
  };

  const maybeStop = () => {
    if (!hasSubscribers()) stop();
  };

  return {
    seed(samples) {
      if (samples.length === 0) return;
      const sorted = [...samples].sort((a, b) => a.ts - b.ts);
      const touched = new Set<string>();
      for (const s of sorted) {
        pushSample(s, false);
        touched.add(s.node_id);
      }
      for (const id of touched) {
        nodeListeners.get(id)?.forEach((l) => l());
      }
      allListeners.forEach((l) => l());
    },
    latestAll: () => latestSnapshot,
    latest: (nodeId) => {
      const list = buckets.get(nodeId);
      return list?.[list.length - 1];
    },
    series: (nodeId) => buckets.get(nodeId) ?? EMPTY_SERIES,
    subscribeNode(nodeId, listener) {
      let set = nodeListeners.get(nodeId);
      if (!set) {
        set = new Set();
        nodeListeners.set(nodeId, set);
      }
      set.add(listener);
      ensureConnected();
      return () => {
        set.delete(listener);
        if (set.size === 0) nodeListeners.delete(nodeId);
        maybeStop();
      };
    },
    subscribeAll(listener) {
      allListeners.add(listener);
      ensureConnected();
      return () => {
        allListeners.delete(listener);
        maybeStop();
      };
    },
    status: () => status,
    onStatus(listener) {
      statusListeners.add(listener);
      return () => void statusListeners.delete(listener);
    },
  };
}

const EMPTY_SERIES: readonly NodeTelemetrySample[] = [];
