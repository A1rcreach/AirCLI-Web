import { useSyncExternalStore } from "react";

/** 与 tokens.css 中 @theme 的 --breakpoint-* 一致，由 tokens.test.ts 检查 */
export const BREAKPOINTS = { narrow: 640, compact: 960, inspector: 1280, wide: 1600 } as const;

/** 矮视口（手机横屏等）的高度上限：与 app.css 的 short 变体一致 */
export const SHORT_VIEWPORT = 560;

const NARROW_MEDIA_QUERY = `(max-width: ${BREAKPOINTS.narrow - 1}px)`;

function subscribe(callback: () => void) {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

function subscribeNarrow(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  if (typeof window.matchMedia !== "function") {
    return subscribe(callback);
  }
  const mql = window.matchMedia(NARROW_MEDIA_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getNarrowSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia(NARROW_MEDIA_QUERY).matches;
  }
  return window.innerWidth < BREAKPOINTS.narrow;
}

export function useViewportWidth(): number {
  return useSyncExternalStore(subscribe, () => window.innerWidth, () => 1440);
}

/** 视口是否窄于 narrow 断点（< 640px）：基于 matchMedia 仅在跨越断点时触发重渲染。 */
export function useNarrowViewport(): boolean {
  return useSyncExternalStore(subscribeNarrow, getNarrowSnapshot, () => false);
}

/** 视口是否矮（高度不足 SHORT_VIEWPORT）：横屏手机上把固定的页头收紧 */
export function useShortViewport(): boolean {
  return useSyncExternalStore(subscribe, () => window.innerHeight < SHORT_VIEWPORT, () => false);
}
