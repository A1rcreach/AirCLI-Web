import { useSyncExternalStore } from "react";

/** 与 tokens.css 中 @theme 的 --breakpoint-* 一致，由 viewport.test.ts 检查 */
export const BREAKPOINTS = { narrow: 640, compact: 960, inspector: 1280, wide: 1600 } as const;

/** 矮视口（手机横屏等）的高度上限：与 app.css 的 short 变体一致 */
export const SHORT_VIEWPORT = 560;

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

/** 视口是否矮（高度不足 SHORT_VIEWPORT）：横屏手机上把固定的页头收紧 */
export function useShortViewport(): boolean {
  return useSyncExternalStore(subscribe, () => window.innerHeight < SHORT_VIEWPORT, () => false);
}
