/**
 * 单一共享 IntersectionObserver 原语：
 * 为离屏元素标记 data-offscreen="true"，以便 CSS 暂停非可见高频微动画并释放 will-change 合成层，
 * 同时避免 content-visibility: auto 隐式 contain: layout paint 破坏 CSS subgrid 或裁切外阴影。
 */

const ROOT_MARGIN = "120px 0px";

let sharedObserver: IntersectionObserver | null = null;
let observedCount = 0;

function ensureObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver !== "function") return null;
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target;
          if (!(el instanceof HTMLElement)) continue;
          if (entry.isIntersecting) {
            delete el.dataset.offscreen;
          } else {
            el.dataset.offscreen = "true";
          }
        }
      },
      { rootMargin: ROOT_MARGIN, threshold: 0 },
    );
  }
  return sharedObserver;
}

/** 订阅元素离屏状态，返回对称注销函数；最后一个目标注销时自动断开共享 observer。 */
export function observeOffscreenPause(element: HTMLElement): () => void {
  const observer = ensureObserver();
  if (!observer) return () => undefined;
  observer.observe(element);
  observedCount += 1;
  return () => {
    observer.unobserve(element);
    delete element.dataset.offscreen;
    observedCount = Math.max(0, observedCount - 1);
    if (observedCount === 0 && sharedObserver) {
      sharedObserver.disconnect();
      sharedObserver = null;
    }
  };
}
