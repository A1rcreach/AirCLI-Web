import { useLayoutEffect, type ReactNode } from "react";
import { LazyMotion, MotionConfig, domMax } from "motion/react";
import { useAppearancePrefs } from "../appearance-prefs";

export type MotionPreference = "system" | "reduce";

export interface MotionProviderProps {
  readonly preference?: MotionPreference;
  readonly children: ReactNode;
}

/**
 * 全局动效边界（纯 L0 原语，不依赖 settings）：
 * - LazyMotion(domMax) 按需加载 layoutId / 布局形变与标准动画能力；
 * - 优先消费宿主传入的 preference（"reduce" | "system"），缺省时回退读取 L0 本地外观偏好，
 *   同步联动 prefers-reduced-motion 与 <html data-motion="reduce">。
 */
export function MotionProvider({ preference, children }: MotionProviderProps) {
  const localPrefs = useAppearancePrefs();
  const effective: MotionPreference = preference ?? (localPrefs.motion === "reduce" ? "reduce" : "system");
  const reducedMotion = effective === "reduce" ? "always" : "user";
  // 减弱动态生效时同步到 <html data-motion="reduce">，让 CSS 微动（背景漂移、状态呼吸）也随之停止
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (effective === "reduce") root.dataset.motion = "reduce";
    else delete root.dataset.motion;
  }, [effective]);
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion={reducedMotion}>{children}</MotionConfig>
    </LazyMotion>
  );
}
