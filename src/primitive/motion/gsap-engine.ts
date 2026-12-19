import type gsapType from "gsap";
import { isMotionReduced } from "../reduced-motion";

type GsapCore = typeof gsapType;

let gsapPromise: Promise<GsapCore> | null = null;

/**
 * 按需懒加载 GSAP 核心（保持首屏入口包轻量，首次触发动效编排后常驻缓存）。
 */
export function loadGsap(): Promise<GsapCore> {
  if (!gsapPromise) {
    gsapPromise = import("gsap").then((mod) => mod.gsap ?? mod.default);
  }
  return gsapPromise;
}

export interface CinematicContextHandle {
  revert: () => void;
}

/**
 * 在指定 DOM 作用域内异步创建受管 GSAP 上下文：
 * - 减弱动态（data-motion="reduce" / prefers-reduced-motion）时直接跳过补间；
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

  void loadGsap().then((gsap) => {
    if (cancelled || isMotionReduced()) return;
    ctx = gsap.context(() => {
      build(gsap);
    }, scope);
  });

  return {
    revert: () => {
      cancelled = true;
      ctx?.revert();
      ctx = null;
    },
  };
}
