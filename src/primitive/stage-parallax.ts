import { isMotionReduced } from "./reduced-motion";

/**
 * 视差景深层次（待办第 6 条）：
 * 主舞台内的滚动区（#main 内的 [data-scroll-region]，以及 #main 自身）滚动时，用 rAF 节流把滚动量
 * 换算成三个只增不减抖动的位移变量，写到 <html> 上供 CSS 读取：
 * - --stage-parallax-back：背景光场层（最远，位移最大、方向与滚动相反，显得“慢”）；
 * - --stage-parallax-mid：页头氛围光晕层（中景）；
 * - --stage-parallax-fore：前景关键指标 / 状态球（最近，极轻微反向漂移）。
 * 位移都经过上限钳制（BACK_MAX / MID_MAX / FORE_MAX），幅度克制不晕眩；只驱动 translate，零布局重排。
 * 减弱动态效果时全部归零并不再监听滚动。
 */

export const STAGE_PARALLAX_VARS = ["--stage-parallax-back", "--stage-parallax-mid", "--stage-parallax-fore"] as const;

export const PARALLAX = {
  back: { rate: 0.07, max: 26 },
  mid: { rate: 0.035, max: 12 },
  fore: { rate: 0.012, max: 4 },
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

function write(root: HTMLElement, scrollY: number) {
  root.style.setProperty("--stage-scroll-y", String(Math.max(0, Math.round(scrollY))));
  root.style.setProperty("--stage-parallax-back", parallaxOffset(scrollY, PARALLAX.back.rate, PARALLAX.back.max) + "px");
  root.style.setProperty("--stage-parallax-mid", parallaxOffset(scrollY, PARALLAX.mid.rate, PARALLAX.mid.max) + "px");
  root.style.setProperty("--stage-parallax-fore", parallaxOffset(scrollY, PARALLAX.fore.rate, PARALLAX.fore.max) + "px");
}

function reset(root: HTMLElement) {
  root.style.setProperty("--stage-scroll-y", "0");
  for (const v of STAGE_PARALLAX_VARS) root.style.setProperty(v, "0px");
}

/** 安装主舞台滚动视差；返回卸载函数。 */
export function installStageParallax(): () => void {
  if (typeof document === "undefined") return () => undefined;
  const root = document.documentElement;
  let frame = 0;
  let pending: HTMLElement | null = null;
  let listening = false;

  const flush = () => {
    frame = 0;
    const el = pending;
    pending = null;
    if (!el || !el.isConnected) return;
    if (isMotionReduced()) {
      reset(root);
      return;
    }
    write(root, el.scrollTop);
  };

  const onScroll = (event: Event) => {
    const main = document.getElementById("main");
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
    if (isMotionReduced()) {
      stop();
      reset(root);
    } else {
      start();
      // 视图切换后从当前滚动区位置重新取值（没有滚动区时归零）
      const main = document.getElementById("main");
      const scroller = main?.querySelector<HTMLElement>("[data-scroll-region]") ?? main;
      write(root, scroller?.scrollTop ?? 0);
    }
  };

  // 视图切换会替换滚动区：只在滚动区被加入 / 移除时重新取值，普通内容更新不触发
  const viewObserver =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver((records) => {
          const touched = (nodes: NodeList) =>
            Array.from(nodes).some((n) => n instanceof Element && (n.hasAttribute("data-scroll-region") || n.querySelector("[data-scroll-region]") !== null || n.id === "main"));
          if (records.some((r) => touched(r.addedNodes) || touched(r.removedNodes))) sync();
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
    mq?.removeEventListener?.("change", sync);
    observer?.disconnect();
    viewObserver?.disconnect();
    reset(root);
  };
}
