import { useEffect, useLayoutEffect, useRef, type DependencyList, type RefObject } from "react";
import { useMotionReduced } from "../reduced-motion";
import { useHydrationReady } from "../perf";
import { CINEMATIC_DURATION, CINEMATIC_EASE, CINEMATIC_STAGGER } from "./springs";
import { getLoadedGsap, loadGsap, runCinematicContext } from "./gsap-engine";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;


/** 首帧预置元素透明与位移初态，并返回还原函数（避免冷启动 GSAP 加载前闪出终态）。 */
function presetEntranceStyle(el: Element, y: number, scale: number): () => void {
  if (!(el instanceof HTMLElement) && !(el instanceof SVGElement)) {
    return () => {};
  }
  const prevOpacity = el.style.opacity;
  const prevTransform = el.style.transform;
  el.style.opacity = "0";
  el.style.transform = `translate3d(0, ${y}px, 0) scale(${scale})`;
  return () => {
    el.style.opacity = prevOpacity;
    el.style.transform = prevTransform;
  };
}
export interface CinematicRevealOptions {
  /** 初始垂直位移（px，默认 14） */
  readonly y?: number;
  /** 初始微缩放（默认 0.992） */
  readonly scale?: number;
  /** 动画时长（秒） */
  readonly duration?: number;
  /** 延时（秒） */
  readonly delay?: number;
  /** 禁用开关 */
  readonly disabled?: boolean;
}

/**
 * 单个元素的电影感景深入场 Hook（GSAP 驱动，首帧绘制前同步预置初态，杜绝 1→0→1 闪烁）。
 */
export function useCinematicReveal<T extends Element>(
  ref: RefObject<T | null>,
  options: CinematicRevealOptions = {},
): void {
  const reduced = useMotionReduced();
  const idleReady = useHydrationReady(2);
  const deferredInitialRef = useRef(false);
  const {
    y = 14,
    scale = 0.992,
    duration = CINEMATIC_DURATION.stage,
    delay = 0,
    disabled = false,
  } = options;

  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (reduced || disabled || !el) return;

    // 首屏 Stage 0/1 阶段不阻塞绘制、不拉回 opacity:0；待 Stage 2 空闲后预热 GSAP 供后续切页使用
    if (!idleReady && !getLoadedGsap()) {
      deferredInitialRef.current = true;
      return;
    }
    if (deferredInitialRef.current) {
      deferredInitialRef.current = false;
      void loadGsap();
      return;
    }

    if (getLoadedGsap()) {
      const handle = runCinematicContext(el, (gsap) => {
        gsap.from(el, {
          opacity: 0,
          y,
          scale,
          duration,
          delay,
          ease: CINEMATIC_EASE.entrance,
          clearProps: "transform,opacity",
        });
      });
      return () => handle.revert();
    }

    // 首次冷启动尚未加载 GSAP：首帧绘制前同步预置初态，加载完后无缝从初态补间至终态
    const restoreStyle = presetEntranceStyle(el, y, scale);

    const handle = runCinematicContext(el, (gsap) => {
      gsap.to(el, {
        opacity: 1,
        y: 0,
        scale: 1,
        duration,
        delay,
        ease: CINEMATIC_EASE.entrance,
        clearProps: "transform,opacity",
      });
    });

    return () => {
      handle.revert();
      restoreStyle();
    };
  }, [ref, reduced, disabled, idleReady, y, scale, duration, delay]);
}

export interface StaggerEntranceOptions {
  /** 子元素选择器（相对于容器） */
  readonly selector: string;
  /** 初始垂直位移（px，默认 14） */
  readonly y?: number;
  /** 错峰步长（秒，默认 CINEMATIC_STAGGER.stage） */
  readonly stagger?: number;
  /** 单项时长（秒） */
  readonly duration?: number;
  /** 整体延时（秒） */
  readonly delay?: number;
  /** 禁用开关 */
  readonly disabled?: boolean;
}

/**
 * 容器级错峰景深入场编排 Hook（GSAP Timeline 驱动，useLayoutEffect 同步首帧预置，杜绝切页后 1→0→1 闪屏）。
 */
export function useStaggerEntrance<T extends Element>(
  containerRef: RefObject<T | null>,
  options: StaggerEntranceOptions,
  deps: DependencyList = [],
): void {
  const reduced = useMotionReduced();
  const idleReady = useHydrationReady(2);
  const deferredInitialRef = useRef(false);
  const {
    selector,
    y = 14,
    stagger = CINEMATIC_STAGGER.stage,
    duration = CINEMATIC_DURATION.stage,
    delay = 0.02,
    disabled = false,
  } = options;

  useIsomorphicLayoutEffect(() => {
    const container = containerRef.current;
    if (reduced || disabled || !container) return;
    const targets = Array.from(container.querySelectorAll<HTMLElement>(selector));
    if (targets.length === 0) return;

    // 首屏 Stage 0/1 保持内容直出不闪白；Stage 2 空闲时段静默预热 GSAP，避免已可见元素 1→0→1 回闪
    if (!idleReady && !getLoadedGsap()) {
      deferredInitialRef.current = true;
      return;
    }
    if (deferredInitialRef.current) {
      deferredInitialRef.current = false;
      void loadGsap();
      return;
    }

    if (getLoadedGsap()) {
      const handle = runCinematicContext(container, (gsap) => {
        const tl = gsap.timeline({ delay });
        tl.from(targets, {
          opacity: 0,
          y,
          duration,
          stagger,
          ease: CINEMATIC_EASE.entrance,
          clearProps: "transform,opacity",
        });
      });
      return () => handle.revert();
    }

    // 首次冷启动尚未加载 GSAP：绘制前同步预置初态，避免先以 opacity:1 闪出一帧再被拉回 0
    const saved = targets.map((el) => ({
      el,
      opacity: el.style.opacity,
      transform: el.style.transform,
    }));
    for (const el of targets) {
      el.style.opacity = "0";
      el.style.transform = `translate3d(0, ${y}px, 0)`;
    }

    const handle = runCinematicContext(container, (gsap) => {
      const tl = gsap.timeline({ delay });
      tl.to(targets, {
        opacity: 1,
        y: 0,
        duration,
        stagger,
        ease: CINEMATIC_EASE.entrance,
        clearProps: "transform,opacity",
      });
    });

    return () => {
      handle.revert();
      for (const s of saved) {
        s.el.style.opacity = s.opacity;
        s.el.style.transform = s.transform;
      }
    };
  }, [containerRef, reduced, disabled, idleReady, selector, y, stagger, duration, delay, ...deps]);
}

/**
 * 精密光学 SVG 弧环 GSAP 补间 Hook：
 * - 首次激活从满偏移（空弧）顺滑绘制到目标读数；
 * - 后续采样变化时直接从当前偏移丝滑过渡到新值；
 * - 减弱动态时立即定位，零持续动画。
 */
export function useOpticalArcTween(
  circleRef: RefObject<SVGCircleElement | null>,
  targetOffset: number,
  arcLength: number,
  active: boolean,
): void {
  const reduced = useMotionReduced();
  const idleReady = useHydrationReady(2);
  const drawnRef = useRef(false);

  useEffect(() => {
    const el = circleRef.current;
    if (!el || !active) {
      drawnRef.current = false;
      return;
    }
    if (reduced || !idleReady) {
      el.style.strokeDashoffset = String(targetOffset);
      drawnRef.current = true;
      return;
    }

    let cancelled = false;
    let tween: { kill: () => void } | null = null;
    const isInitial = !drawnRef.current;
    drawnRef.current = true;

    void loadGsap().then((gsap) => {
      if (cancelled || !circleRef.current) return;
      if (isInitial) {
        tween = gsap.fromTo(
          circleRef.current,
          { strokeDashoffset: arcLength },
          {
            strokeDashoffset: targetOffset,
            duration: CINEMATIC_DURATION.optical,
            ease: CINEMATIC_EASE.optical,
          },
        );
      } else {
        tween = gsap.to(circleRef.current, {
          strokeDashoffset: targetOffset,
          duration: CINEMATIC_DURATION.fast,
          ease: CINEMATIC_EASE.subtle,
        });
      }
    });

    return () => {
      cancelled = true;
      tween?.kill();
    };
  }, [circleRef, targetOffset, arcLength, active, reduced, idleReady]);
}
