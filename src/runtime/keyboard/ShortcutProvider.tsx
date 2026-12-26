import { useEffect, useState, type ReactNode } from "react";
import { ShortcutDispatcher } from "./dispatcher";
import { altChordOf, keyOf } from "./sequence";
import { ShortcutContext } from "./shortcut-context";

/** 挂唯一的 keydown 监听。Alt 组合键按物理键码归一，其余沿用 keyOf；未命中的导航键走 navHandlers。 */
export function ShortcutProvider({ children }: { children: ReactNode }) {
  const [dispatcher] = useState(() => new ShortcutDispatcher());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.repeat) return;
      const el = e.target as HTMLElement | null;
      const inEditable = Boolean(el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)));
      const key = e.altKey ? altChordOf(e) : keyOf(e);
      if (key && dispatcher.handle(key, { inEditable, now: performance.now() })) {
        e.preventDefault();
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && dispatcher.handleNav(e, { inEditable })) {
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatcher]);
  return <ShortcutContext.Provider value={dispatcher}>{children}</ShortcutContext.Provider>;
}
