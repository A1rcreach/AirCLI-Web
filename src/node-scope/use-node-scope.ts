import { createContext, useContext, useSyncExternalStore } from "react";
import type { NodeScopeStore, NodeScopeTarget } from "./store";

export interface NodeScopeContextValue {
  store: NodeScopeStore;
}

export const NodeScopeContext = createContext<NodeScopeContextValue | null>(null);

export function useNodeScope(): NodeScopeTarget & {
  isRemote: boolean;
  setNode: (nodeId: string | null, label?: string) => void;
  resetNode: () => void;
} {
  const ctx = useContext(NodeScopeContext);
  if (!ctx) throw new Error("useNodeScope must be used within NodeScopeProvider");
  const target = useSyncExternalStore(ctx.store.subscribe, ctx.store.get, ctx.store.get);
  return {
    ...target,
    isRemote: target.nodeId !== null,
    setNode: (nodeId, label) => ctx.store.set({ nodeId, label }),
    resetNode: () => ctx.store.reset(),
  };
}
