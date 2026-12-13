import { useEffect, useState, type ReactNode } from "react";
import { ShortcutDispatcher } from "./dispatcher";
import { keyOf } from "./sequence";
import { ShortcutContext } from "./shortcut-context";

/** 挂唯一的 keydown 监听。 */
export function ShortcutProvider({ children }: { children: ReactNode }) {
  const [dispatcher] = useState(() => new ShortcutDispatcher());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = keyOf(e);
      if (!key) return;
      const el = e.target as HTMLElement | null;
      const inEditable = Boolean(el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)));
      if (dispatcher.handle(key, { inEditable, now: performance.now() })) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatcher]);
  return <ShortcutContext.Provider value={dispatcher}>{children}</ShortcutContext.Provider>;
}
