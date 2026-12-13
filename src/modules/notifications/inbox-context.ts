import { createContext, useContext, useSyncExternalStore } from "react";
import type { InboxStore } from "./store";

export const InboxContext = createContext<InboxStore | null>(null);

export function useInbox() {
  const store = useContext(InboxContext);
  if (!store) throw new Error("必须在 InboxProvider 内使用");
  return { store, state: useSyncExternalStore(store.subscribe, store.getState) };
}
