import { useEffect, useMemo, useState, type ReactNode } from "react";
import { checkHintsAgainstCatalog, indexHints, type SettingHint } from "./hints";
import type { SettingSource } from "./source";
import { SettingsStore } from "./store";
import { SettingsContext, useSettingHints, useSettingsStore } from "./settings-context";

/** 已登录边界内挂载：启动校对设置并与窗口焦点同步，未登录页面不触发任何后端请求。 */
export function SettingsSync() {
  const store = useSettingsStore();
  const index = useSettingHints();

  useEffect(() => {
    void store.reconcile().then(() => {
      const items = store.getState().catalog?.items;
      if (items) checkHintsAgainstCatalog(index, items, import.meta.env.DEV);
    });
    const onFocus = () => void store.reconcile();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [store, index]);

  return null;
}

/** 创建设置容器：先渲染本地缓存；sync=false 时仅提供本地态，由已登录边界的 SettingsSync 负责服务端校对。 */
export function SettingsProvider({
  source,
  hints,
  storage,
  sync = true,
  children,
}: {
  source: SettingSource;
  hints: readonly (readonly SettingHint[])[];
  storage?: Storage;
  sync?: boolean;
  children: ReactNode;
}) {
  const [store] = useState(() => new SettingsStore(source, storage));
  const index = useMemo(() => indexHints(hints), [hints]);
  const value = useMemo(() => ({ store, hints: index }), [store, index]);
  return (
    <SettingsContext.Provider value={value}>
      {sync ? <SettingsSync /> : null}
      {children}
    </SettingsContext.Provider>
  );
}
