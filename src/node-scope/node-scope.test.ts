import { describe, expect, it, vi } from "vitest";
import { STORAGE_KEYS } from "../primitive/storage/keys";
import { createNodeScopeStore } from "./store";

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => {
      data.delete(k);
    },
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

describe("NodeScopeStore", () => {
  it("defaults to local (nodeId: null) and persists updates", () => {
    const storage = memoryStorage();
    const store = createNodeScopeStore(storage);
    expect(store.get()).toEqual({ nodeId: null });

    const listener = vi.fn();
    const unsub = store.subscribe(listener);

    store.set({ nodeId: "node-1", label: "edge-hk" });
    expect(store.get()).toEqual({ nodeId: "node-1", label: "edge-hk" });
    expect(listener).toHaveBeenCalledTimes(1);
    const raw = storage.getItem(STORAGE_KEYS.nodeScope);
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw ?? "")).toEqual({ nodeId: "node-1", label: "edge-hk" });

    // setting the exact same target does not fire listeners
    store.set({ nodeId: "node-1", label: "edge-hk" });
    expect(listener).toHaveBeenCalledTimes(1);

    store.reset();
    expect(store.get()).toEqual({ nodeId: null });
    expect(storage.getItem(STORAGE_KEYS.nodeScope)).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);

    unsub();
    store.set({ nodeId: "node-2" });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("restores valid persisted scope and ignores corrupted storage", () => {
    const valid = createNodeScopeStore(memoryStorage({ [STORAGE_KEYS.nodeScope]: JSON.stringify({ nodeId: "n9", label: "eu-1" }) }));
    expect(valid.get()).toEqual({ nodeId: "n9", label: "eu-1" });

    const corrupt = createNodeScopeStore(memoryStorage({ [STORAGE_KEYS.nodeScope]: "{bad-json" }));
    expect(corrupt.get()).toEqual({ nodeId: null });
  });
});
