import { useSyncExternalStore } from "react";

/** 与 tokens.css 中 @theme 的 --breakpoint-* 一致，由 viewport.test.ts 检查 */
export const BREAKPOINTS = { narrow: 640, compact: 960, inspector: 1280, wide: 1600 } as const;

export type ViewportClass = "narrow" | "compact" | "regular" | "wide";

export function classifyWidth(width: number): ViewportClass {
  if (width < BREAKPOINTS.narrow) return "narrow";
  if (width < BREAKPOINTS.compact) return "compact";
  if (width < BREAKPOINTS.wide) return "regular";
  return "wide";
}

function subscribe(callback: () => void) {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

export function useViewportWidth(): number {
  return useSyncExternalStore(subscribe, () => window.innerWidth, () => 1440);
}
