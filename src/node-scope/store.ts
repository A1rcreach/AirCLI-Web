import { STORAGE_KEYS } from "../primitive/storage/keys";

export interface NodeScopeTarget {
  /** null 表示控制面本机（Hub / Standalone），字符串表示远端 Spoke node_id */
  nodeId: string | null;
  /** 节点展示名（若已从名录解析） */
  label?: string;
}

export interface NodeScopeStore {
  get(): NodeScopeTarget;
  set(target: NodeScopeTarget): void;
  reset(): void;
  subscribe(listener: () => void): () => void;
}

const STORAGE_KEY = STORAGE_KEYS.nodeScope;

function readInitial(storage?: Storage): NodeScopeTarget {
  if (!storage) return { nodeId: null };
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { nodeId: null };
    const parsed = JSON.parse(raw) as Partial<NodeScopeTarget>;
    if (typeof parsed.nodeId === "string" && parsed.nodeId.trim()) {
      return { nodeId: parsed.nodeId, label: typeof parsed.label === "string" ? parsed.label : undefined };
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
      const normalized: NodeScopeTarget = target.nodeId ? { nodeId: target.nodeId, label: target.label } : { nodeId: null };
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
