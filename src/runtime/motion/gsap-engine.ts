import type gsapType from "gsap";
import { isMotionReduced } from "../../primitive/reduced-motion";

type GsapCore = typeof gsapType;

let gsapPromise: Promise<GsapCore> | null = null;
let gsapSync: GsapCore | null = null;

/**
 * 按需懒加载 GSAP 核心（保持首屏入口包轻量，首次触发动效编排后常驻缓存）。
 */
export function loadGsap(): Promise<GsapCore> {
  if (!gsapPromise) {
    gsapPromise = import("gsap").then((mod) => {
      const core = mod.gsap ?? mod.default;
      gsapSync = core;
      return core;
    });
  }
  return gsapPromise;
}

/** 若 GSAP 已完成懒加载则同步返回实例，否则返回 null。 */
export function getLoadedGsap(): GsapCore | null {
  return gsapSync;
}

export interface CinematicContextHandle {
  revert: () => void;
}

/**
 * 在指定 DOM 作用域内创建受管 GSAP 上下文：
 * - 减弱动态（data-motion="reduce" / prefers-reduced-motion）时直接跳过补间；
 * - 若 GSAP 已常驻缓存，则在当前帧同步创建上下文（配合 useLayoutEffect 彻底消除首帧 1→0→1 闪烁）；
 * - 组件卸载时自动取消未完成加载并完整调用 ctx.revert()，杜绝内存泄漏。
 */
export function runCinematicContext(
  scope: Element | null | undefined,
  build: (gsap: GsapCore) => void,
): CinematicContextHandle {
  if (!scope || isMotionReduced()) {
    return { revert: () => undefined };
  }
  let cancelled = false;
  let ctx: ReturnType<GsapCore["context"]> | null = null;

  if (gsapSync) {
    const core = gsapSync;
    ctx = core.context(() => {
      build(core);
    }, scope);
  } else {
    void loadGsap().then((gsap) => {
      if (cancelled || isMotionReduced()) return;
      ctx = gsap.context(() => {
        build(gsap);
      }, scope);
    });
  }

  return {
    revert: () => {
      cancelled = true;
      ctx?.revert();
      ctx = null;
    },
  };
}
