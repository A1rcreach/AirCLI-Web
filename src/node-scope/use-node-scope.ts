import { createContext, useCallback, useContext, useSyncExternalStore } from "react";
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
  const { store } = ctx;
  // 回调引用稳定：它们是路由同步 effect 的依赖，若每次渲染都换新引用，任何重渲染（例如登出时清空节点作用域）都会重跑同步并把 URL 里的 Spoke 写回去
  const setNode = useCallback((nodeId: string | null, label?: string) => store.set({ nodeId, label }), [store]);
  const resetNode = useCallback(() => store.reset(), [store]);
  return {
    ...target,
    isRemote: target.nodeId !== null,
    setNode,
    resetNode,
  };
}
