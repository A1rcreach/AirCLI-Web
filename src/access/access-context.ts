import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import type { AccessStore } from "./store";
import type { Availability, Need, OpName } from "./model";

export const AccessContext = createContext<AccessStore | null>(null);

export function useAccessStore(): AccessStore {
  const store = useContext(AccessContext);
  if (!store) throw new Error("必须在 AccessProvider 内使用");
  return store;
}

export function useAccessState() {
  const store = useAccessStore();
  return useSyncExternalStore(store.subscribe, store.getState);
}

/** 业务侧唯一入口：声明需要的 op（可带资源名），得到可用性 */
export function useAvailability(op: OpName, resource?: string, params?: unknown): Availability {
  const store = useAccessStore();
  const state = useAccessState();
  const need: Need = useMemo(() => {
    const n: Need = resource === undefined ? { op } : { op, resource };
    if (params !== undefined) n.params = params;
    return n;
  }, [op, resource, params]);
  // state 变化即重算；store.availability 读的就是 state
  return useMemo(() => store.availability(need), [store, need, state]); // eslint-disable-line react-hooks/exhaustive-deps
}
