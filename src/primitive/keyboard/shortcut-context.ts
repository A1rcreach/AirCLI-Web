import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import type { ShortcutDispatcher } from "./dispatcher";

export const ShortcutContext = createContext<ShortcutDispatcher | null>(null);

function useDispatcher(): ShortcutDispatcher {
  const d = useContext(ShortcutContext);
  if (!d) throw new Error("必须在 ShortcutProvider 内使用");
  return d;
}

/** 登记一个快捷键；run 总是用最新的闭包。keys 为 null 时不登记。 */
export function useShortcut(id: string, keys: string | null, run: () => void) {
  const dispatcher = useDispatcher();
  const ref = useRef(run);
  useEffect(() => {
    ref.current = run;
  });
  useEffect(() => (keys ? dispatcher.register({ id, keys, run: () => ref.current() }) : undefined), [dispatcher, id, keys]);
}

/** 当前登记的全部绑定（只读） */
export function useShortcutBindings() {
  const d = useDispatcher();
  return useSyncExternalStore(d.subscribe, d.list);
}
