import { useEffect, useState, type ReactNode } from "react";
import { AccessContext } from "./access-context";
import type { FactSource } from "./model";
import { AccessStore } from "./store";

/** 进入应用即取一次快照；窗口重新获得焦点时刷新（v1 无推送）。 */
export function AccessProvider({ source, children }: { source: FactSource; children: ReactNode }) {
  const [store] = useState(() => new AccessStore(source));
  useEffect(() => {
    void store.refresh();
    const onFocus = () => void store.refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      store.dispose();
    };
  }, [store]);
  return <AccessContext.Provider value={store}>{children}</AccessContext.Provider>;
}
