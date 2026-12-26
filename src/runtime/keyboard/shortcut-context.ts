import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import type { NavKeyHandler, ShortcutDispatcher } from "./dispatcher";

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

/** 登记非字符导航键处理器（如 ArrowDown/ArrowUp/Enter/Escape），受统一 ShortcutProvider 调度。 */
export function useNavigationKey(handler: NavKeyHandler, enabled = true) {
  const dispatcher = useDispatcher();
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => (enabled ? dispatcher.registerNavHandler((e, ctx) => ref.current(e, ctx)) : undefined), [dispatcher, enabled]);
}

/** 可选登记非字符导航键处理器：在 ShortcutProvider 内自动接入全局调度，在独立测试中无 Provider 时优雅降级。 */
export function useOptionalNavigationKey(handler: NavKeyHandler, enabled = true) {
  const dispatcher = useContext(ShortcutContext);
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(
    () => (dispatcher && enabled ? dispatcher.registerNavHandler((e, ctx) => ref.current(e, ctx)) : undefined),
    [dispatcher, enabled],
  );
}

/** 当前登记的全部绑定（只读） */
export function useShortcutBindings() {
  const d = useDispatcher();
  return useSyncExternalStore(d.subscribe, d.list);
}
