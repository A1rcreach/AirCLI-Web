import { useEffect, type ReactNode } from "react";
import { AccessContext } from "./access-context";
import type { AccessStore } from "./store";

/** 进入应用即取一次快照；窗口重新获得焦点时刷新（v1 无推送）。仓库由应用装配点创建（它同时给传输层提供确认档位）。 */
export function AccessProvider({ store, children }: { store: AccessStore; children: ReactNode }) {
  useEffect(() => {
    void store.refresh();
    const onFocus = () => void store.refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [store]);
  return <AccessContext.Provider value={store}>{children}</AccessContext.Provider>;
}
