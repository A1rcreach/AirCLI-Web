import type { Transition } from "motion/react";

/** 物理弹簧预设：对应精密仪器交互的三个核心节奏 */
export const SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 460,
  damping: 34,
  mass: 0.7,
};

export const SPRING_STAGE: Transition = {
  type: "spring",
  stiffness: 320,
  damping: 30,
  mass: 0.9,
};

export const SPRING_OVERLAY: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 32,
  mass: 0.85,
};

export const EASE_CRAFT: [number, number, number, number] = [0.22, 1, 0.36, 1];
