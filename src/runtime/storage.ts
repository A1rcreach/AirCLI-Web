import { useSyncExternalStore } from "react";
import type { StorageStore } from "../primitive/storage";

/** 订阅存储并返回当前值；服务端/首帧快照为默认值 */
export function useStorageValue<T>(store: StorageStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.getFallback);
}
