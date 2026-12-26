import { isMotionReduced } from "./reduced-motion";

/**
 * 视差景深层次（叶子节点局部驱动，零整树样式重算）：
 * 主舞台内的滚动区（#main 内的 [data-scroll-region]，以及 #main 自身）滚动时，用 rAF 节流把滚动量
 * 换算成两个受限反向位移变量，直接写入各自无子节点的叶子视觉层：
 * - --stage-parallax-back → [data-stage-backdrop]（背景光场层，最远，位移最大）；
 * - --stage-parallax-mid → [data-head-glow]（页头氛围光晕层，中景）。
 *
 * 架构边界：
 * - 严禁向 document.documentElement 写滚动 CSS 变量（避免触发全 DOM 树继承样式重算与滚动掉帧闪烁）；
 * - 严禁对包含 backdrop-filter 玻璃卡与 Canvas 图表的前景滚动内容施加主线程 translate（确保前景 100% 走 GPU 合成器原生滚动）。
 * - 钳制后值未变化时零 DOM 写操作；减弱动态效果时归零并停止监听。
 */

export const PARALLAX = {
  back: { rate: 0.07, max: 26 },
  mid: { rate: 0.035, max: 12 },
} as const;

/** 滚动量 → 受限的反向视差位移（px，保留两位小数） */
export function parallaxOffset(scrollY: number, rate: number, max: number): number {
  if (!Number.isFinite(scrollY) || scrollY <= 0) return 0;
  const v = Math.min(scrollY * rate, max);
  return -Math.round(v * 100) / 100;
}

function isStageScroller(target: EventTarget | null, main: HTMLElement): target is HTMLElement {
  if (!(target instanceof HTMLElement)) return false;
  if (!main.contains(target)) return false;
  return target === main || target.hasAttribute("data-scroll-region");
}

function resolveBackLayer(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-stage-backdrop]");
}

function resolveMidLayers(main: HTMLElement | null): HTMLElement[] {
  const scope = main ?? document;
  return Array.from(scope.querySelectorAll<HTMLElement>("[data-head-glow]"));
}

/** 安装主舞台滚动视差；返回卸载函数。 */
export function installStageParallax(): () => void {
  if (typeof document === "undefined") return () => undefined;
  const root = document.documentElement;
  let frame = 0;
  let syncFrame = 0;
  let pending: HTMLElement | null = null;
  let listening = false;
  let lastBack = "";
  let lastMid = "";
  let cachedMain: HTMLElement | null = null;
  let cachedBack: HTMLElement | null = null;
  let cachedMids: HTMLElement[] | null = null;

  const getMain = (): HTMLElement | null => {
    if (!cachedMain || !cachedMain.isConnected) {
      cachedMain = document.getElementById("main");
    }
    return cachedMain;
  };

  const invalidateCache = () => {
    cachedMain = null;
    cachedBack = null;
    cachedMids = null;
  };

  const applyValues = (backValue: string, midValue: string, force = false) => {
    const main = getMain();
    if (force || backValue !== lastBack) {
      if (!cachedBack || !cachedBack.isConnected) cachedBack = resolveBackLayer();
      if (cachedBack) cachedBack.style.setProperty("--stage-parallax-back", backValue);
      lastBack = backValue;
    }
    if (force || midValue !== lastMid) {
      if (!cachedMids || cachedMids.some((el) => !el.isConnected)) {
        cachedMids = resolveMidLayers(main);
      }
      for (const midEl of cachedMids) {
        midEl.style.setProperty("--stage-parallax-mid", midValue);
      }
      lastMid = midValue;
    }
  };

  const write = (scrollY: number, force = false) => {
    const back = parallaxOffset(scrollY, PARALLAX.back.rate, PARALLAX.back.max) + "px";
    const mid = parallaxOffset(scrollY, PARALLAX.mid.rate, PARALLAX.mid.max) + "px";
    applyValues(back, mid, force);
  };

  const reset = () => {
    applyValues("0px", "0px", true);
  };

  const flush = () => {
    frame = 0;
    const el = pending;
    pending = null;
    if (!el || !el.isConnected) return;
    if (isMotionReduced()) {
      reset();
      return;
    }
    write(el.scrollTop);
  };

  const onScroll = (event: Event) => {
    const main = getMain();
    if (!main || !isStageScroller(event.target, main)) return;
    pending = event.target;
    if (!frame) frame = requestAnimationFrame(flush);
  };

  const start = () => {
    if (listening) return;
    listening = true;
    // scroll 不冒泡，用捕获阶段统一接收主舞台内部各滚动区的滚动
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  };

  const stop = () => {
    if (!listening) return;
    listening = false;
    document.removeEventListener("scroll", onScroll, { capture: true });
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    pending = null;
  };

  const sync = () => {
    invalidateCache();
    if (isMotionReduced()) {
      stop();
      reset();
    } else {
      start();
      // 视图切换后从当前滚动区位置重新取值（没有滚动区时归零）
      const main = getMain();
      const scroller = main?.querySelector<HTMLElement>("[data-scroll-region]") ?? main;
      write(scroller?.scrollTop ?? 0, true);
    }
  };

  const scheduleSync = () => {
    if (typeof requestAnimationFrame !== "function") {
      sync();
      return;
    }
    if (syncFrame) return;
    syncFrame = requestAnimationFrame(() => {
      syncFrame = 0;
      sync();
    });
  };

  // 视图切换会替换滚动区或页头光晕：跳过纯叶子微动节点，只在相关容器变更时按帧合并取值
  const hasRelevantNode = (nodes: NodeList): boolean => {
    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      if (!(n instanceof Element)) continue;
      if (
        n.id === "main" ||
        n.hasAttribute("data-scroll-region") ||
        n.hasAttribute("data-head-glow") ||
        n.hasAttribute("data-stage-backdrop")
      ) {
        return true;
      }
      if (n.childElementCount > 0 && n.querySelector("[data-scroll-region], [data-head-glow], [data-stage-backdrop]") !== null) {
        return true;
      }
    }
    return false;
  };
  const viewObserver =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver((records) => {
          for (const r of records) {
            if (hasRelevantNode(r.addedNodes) || hasRelevantNode(r.removedNodes)) {
              scheduleSync();
              return;
            }
          }
        })
      : null;
  viewObserver?.observe(document.body, { childList: true, subtree: true });

  sync();
  const mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  mq?.addEventListener?.("change", sync);
  let observer: MutationObserver | null = null;
  if (typeof MutationObserver !== "undefined") {
    observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-motion"] });
  }

  return () => {
    stop();
    if (syncFrame) {
      cancelAnimationFrame(syncFrame);
      syncFrame = 0;
    }
    mq?.removeEventListener?.("change", sync);
    observer?.disconnect();
    viewObserver?.disconnect();
    reset();
  };
}
