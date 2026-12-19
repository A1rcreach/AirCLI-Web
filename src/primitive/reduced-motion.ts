import { useSyncExternalStore } from "react";

/**
 * 减弱动态效果的统一判定：系统 prefers-reduced-motion: reduce，或用户设置 ui.motion=reduce
 * （MotionProvider 会把它同步到 <html data-motion="reduce">）。
 * 供共享元素变形、视差景深、光影编排等 JS 驱动的动效在运行时降级为直接切换 / 静止。
 */

const QUERY = "(prefers-reduced-motion: reduce)";

function media(): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  return window.matchMedia(QUERY);
}

export function isMotionReduced(): boolean {
  if (typeof document !== "undefined" && document.documentElement.dataset.motion === "reduce") return true;
  return media()?.matches ?? false;
}

function subscribe(onChange: () => void): () => void {
  const mq = media();
  mq?.addEventListener?.("change", onChange);
  let observer: MutationObserver | null = null;
  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    observer = new MutationObserver(onChange);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
  }
  return () => {
    mq?.removeEventListener?.("change", onChange);
    observer?.disconnect();
  };
}

/** React 组件用：偏好变化时自动重渲染 */
export function useMotionReduced(): boolean {
  return useSyncExternalStore(subscribe, isMotionReduced, () => false);
}
