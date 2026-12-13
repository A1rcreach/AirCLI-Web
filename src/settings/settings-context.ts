import { createContext, useCallback, useContext, useSyncExternalStore } from "react";
import type { SettingKey, SettingValue } from "./catalog";
import type { HintIndex } from "./hints";
import type { Resolved } from "./resolve";
import type { SettingsState, SettingsStore } from "./store";

export interface SettingsContextValue {
  store: SettingsStore;
  hints: HintIndex;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);

function useSettingsContext(): SettingsContextValue {
  const value = useContext(SettingsContext);
  if (!value) throw new Error("设置 Hook 必须在 SettingsProvider 内使用");
  return value;
}

export function useSettingsState(): SettingsState {
  const { store } = useSettingsContext();
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}

export function useSettingHints(): HintIndex {
  return useSettingsContext().hints;
}

/** 生效值（含来源、锁定、下限）；目录还没到时为 undefined，调用方用自己的缺省。 */
export function useResolvedSetting(key: SettingKey): Resolved | undefined {
  const { store } = useSettingsContext();
  useSettingsState();
  return store.resolve(key);
}

export function useSettingValue<T extends SettingValue>(key: SettingKey, fallback: T): T {
  const resolved = useResolvedSetting(key);
  return (resolved?.value as T | undefined) ?? fallback;
}

export function useSetSetting(): (key: SettingKey, value: SettingValue) => Promise<void> {
  const { store } = useSettingsContext();
  return useCallback((key, value) => store.set(key, value), [store]);
}

export function useSettingsStore(): SettingsStore {
  return useSettingsContext().store;
}
