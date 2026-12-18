import { useMemo, type ReactNode } from "react";
import { createNodeScopeStore, type NodeScopeStore } from "./store";
import { NodeScopeContext } from "./use-node-scope";

export function NodeScopeProvider({ store, children }: { store?: NodeScopeStore; children: ReactNode }) {
  const value = useMemo(() => ({ store: store ?? createNodeScopeStore() }), [store]);
  return <NodeScopeContext.Provider value={value}>{children}</NodeScopeContext.Provider>;
}
