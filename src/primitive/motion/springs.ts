import type { Transition } from "motion/react";

/**
 * 统一弹簧物理与电影感节拍器预设（AirCreach Choreography）：
 * - Framer Motion 薄封装层（AnimatePresence / layoutId 共享胶囊 / 抽屉）消费 SPRINGS；
 * - GSAP 时间轴编排层消费 CINEMATIC_EASE / CINEMATIC_DURATION / CINEMATIC_STAGGER。
 */
export const SPRING_SNAPPY: Transition = { type: "spring", stiffness: 460, damping: 34, mass: 0.7 };
export const SPRING_GENTLE: Transition = { type: "spring", stiffness: 260, damping: 32, mass: 1 };
export const SPRING_DRAWER: Transition = { type: "spring", stiffness: 340, damping: 34, mass: 1.05 };
export const SPRING_POPOVER: Transition = { type: "spring", stiffness: 420, damping: 30, mass: 0.8 };
export const SPRING_STAGE: Transition = { type: "spring", stiffness: 320, damping: 30, mass: 0.9 };

export const SPRINGS = {
  snappy: SPRING_SNAPPY,
  gentle: SPRING_GENTLE,
  drawer: SPRING_DRAWER,
  popover: SPRING_POPOVER,
  stage: SPRING_STAGE,
} as const satisfies Record<string, Transition>;

export type SpringName = keyof typeof SPRINGS;
export type MotionPresetName = "crisp" | "fluid" | "calm";

export const MOTION_PRESET_SPRINGS: Readonly<Record<MotionPresetName, Readonly<Record<SpringName, Transition>>>> = {
  crisp: SPRINGS,
  fluid: {
    snappy: { type: "spring", stiffness: 340, damping: 28, mass: 0.78 },
    gentle: { type: "spring", stiffness: 210, damping: 26, mass: 1.05 },
    drawer: { type: "spring", stiffness: 260, damping: 28, mass: 1.1 },
    popover: { type: "spring", stiffness: 320, damping: 25, mass: 0.85 },
    stage: { type: "spring", stiffness: 240, damping: 26, mass: 0.96 },
  },
  calm: {
    snappy: { type: "spring", stiffness: 380, damping: 38, mass: 0.85 },
    gentle: { type: "spring", stiffness: 220, damping: 34, mass: 1.1 },
    drawer: { type: "spring", stiffness: 280, damping: 36, mass: 1.15 },
    popover: { type: "spring", stiffness: 340, damping: 34, mass: 0.9 },
    stage: { type: "spring", stiffness: 260, damping: 34, mass: 1.0 },
  },
};

export function readMotionPreset(
  root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null,
): MotionPresetName {
  const raw = root?.dataset.motionPreset;
  if (raw === "fluid" || raw === "calm" || raw === "crisp") return raw;
  return "crisp";
}

export function getSpring(name: SpringName, preset: MotionPresetName = readMotionPreset()): Transition {
  return MOTION_PRESET_SPRINGS[preset][name];
}

/** 非位移属性（透明度、颜色）工艺缓动曲线 */
export const EASE_CRAFT: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** GSAP 电影节拍器统一缓动与节奏常量 */
export const CINEMATIC_EASE = {
  /** 主舞台入场：利落起势 + 丝绸长尾减速 */
  entrance: "power3.out",
  /** 光学弧环绘制与仪表指针 */
  optical: "expo.out",
  /** 细腻微交互 */
  subtle: "power2.out",
} as const;

export const CINEMATIC_DURATION = {
  fast: 0.32,
  stage: 0.56,
  optical: 0.82,
} as const;

export const CINEMATIC_STAGGER = {
  tight: 0.045,
  stage: 0.07,
} as const;
