import type { ReactNode } from "react";
import { LazyMotion, MotionConfig, domMax } from "motion/react";
import { useSettingValue } from "../settings";

/**
 * 全局动效边界：
 * - LazyMotion(domMax) 按需加载 layoutId / 布局形变与标准动画能力；
 * - 联动系统 prefers-reduced-motion 与用户设置 ui.motion。
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  const pref = String(useSettingValue("ui.motion", "system"));
  const reducedMotion = pref === "reduce" ? "always" : "user";
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion={reducedMotion}>{children}</MotionConfig>
    </LazyMotion>
  );
}
