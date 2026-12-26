import { tryHostId, type HostId } from "../primitive/nominal";
import { STORAGE_KEYS } from "../primitive/storage/keys";

export interface NodeScopeTarget {
  /** null 表示控制面本机（Hub / Standalone），HostId 表示远端 Spoke node_id */
  nodeId: HostId | null;
  /** 节点展示名（若已从名录解析） */
  label?: string;
}

export interface NodeScopeTargetInput {
  nodeId: HostId | string | null;
  label?: string;
}

export interface NodeScopeStore {
  get(): NodeScopeTarget;
  set(target: NodeScopeTargetInput): void;
  reset(): void;
  subscribe(listener: () => void): () => void;
}

const STORAGE_KEY = STORAGE_KEYS.nodeScope;

function readInitial(storage?: Storage): NodeScopeTarget {
  if (!storage) return { nodeId: null };
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { nodeId: null };
    const parsed = JSON.parse(raw) as { nodeId?: unknown; label?: unknown };
    const hostId = tryHostId(parsed.nodeId);
    if (hostId) {
      return { nodeId: hostId, label: typeof parsed.label === "string" ? parsed.label : undefined };
    }
  } catch {
    // ignore corrupted storage
  }
  return { nodeId: null };
}

export function createNodeScopeStore(storage: Storage | undefined = globalThis.sessionStorage): NodeScopeStore {
  let current: NodeScopeTarget = readInitial(storage);
  const listeners = new Set<() => void>();

  const persist = (next: NodeScopeTarget) => {
    if (!storage) return;
    try {
      if (next.nodeId === null) storage.removeItem(STORAGE_KEY);
      else storage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  return {
    get: () => current,
    set(target) {
      const hostId = tryHostId(target.nodeId);
      const normalized: NodeScopeTarget = hostId ? { nodeId: hostId, label: target.label } : { nodeId: null };
      if (current.nodeId === normalized.nodeId && current.label === normalized.label) return;
      current = normalized;
      persist(normalized);
      listeners.forEach((l) => l());
    },
    reset() {
      this.set({ nodeId: null });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
