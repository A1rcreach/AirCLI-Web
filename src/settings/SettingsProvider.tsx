import { useEffect, useMemo, useState, type ReactNode } from "react";
import { checkHintsAgainstCatalog, indexHints, type SettingHint } from "./hints";
import type { SettingSource } from "./source";
import { SettingsStore } from "./store";
import { SettingsContext } from "./settings-context";

/** 创建设置容器：先渲染缓存，挂载后与服务端校对；窗口重新获得焦点时再校对。 */
export function SettingsProvider({ source, hints, storage = globalThis.localStorage, children }: { source: SettingSource; hints: readonly (readonly SettingHint[])[]; storage?: Storage; children: ReactNode }) {
  const [store] = useState(() => new SettingsStore(source, storage));
  const index = useMemo(() => indexHints(hints), [hints]);

  useEffect(() => {
    void store.reconcile().then(() => {
      const items = store.getState().catalog?.items;
      if (items) checkHintsAgainstCatalog(index, items, import.meta.env.DEV);
    });
    const onFocus = () => void store.reconcile();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [store, index]);

  const value = useMemo(() => ({ store, hints: index }), [store, index]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}
