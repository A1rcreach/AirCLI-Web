import { useEffect, useState, type ReactNode } from "react";
import { useAccessState, useAvailability } from "../../access";
import type { NotificationSource } from "./source";
import { InboxStore } from "./store";
import { InboxContext } from "./inbox-context";

/** 有 notify.list 权限时拉取；授权修订号变化与窗口焦点时刷新。 */
export function InboxProvider({ source, children }: { source: NotificationSource; children: ReactNode }) {
  const [store] = useState(() => new InboxStore(source));
  const can = useAvailability("notify.list").state === "available";
  const revision = useAccessState().snapshot?.revision;
  useEffect(() => {
    if (!can) return;
    void store.refresh();
    const onFocus = () => void store.refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [store, can, revision]);
  return <InboxContext.Provider value={store}>{children}</InboxContext.Provider>;
}
