/**
 * 减弱动态效果的统一判定：系统 prefers-reduced-motion: reduce，或用户设置 ui.motion=reduce
 * （MotionProvider 会把它同步到 <html data-motion="reduce">）。
 * 纯零框架实现，供共享元素变形、视差景深、光影编排及 React 运行时 hook 共享。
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

export function subscribeMotionReduced(onChange: () => void): () => void {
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
