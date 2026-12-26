import { useLayoutEffect, type ReactNode } from "react";
import { LazyMotion, MotionConfig, domMax } from "motion/react";
import { useSettingsState, useSettingValue } from "../settings";
import { useAppearancePrefs } from "../primitive/appearance-prefs";

/**
 * 全局动效边界：
 * - LazyMotion(domMax) 按需加载 layoutId / 布局形变与标准动画能力；
 * - 联动系统 prefers-reduced-motion 与用户设置 ui.motion。
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  const settingsState = useSettingsState();
  const rawPref = String(useSettingValue("ui.motion", "system"));
  const localPrefs = useAppearancePrefs();
  const pref = settingsState.status === "live" ? rawPref : (localPrefs.motion ?? rawPref);
  const reducedMotion = pref === "reduce" ? "always" : "user";
  // 用户设置 ui.motion=reduce 时同步到 <html data-motion="reduce">，让 CSS 微动（背景漂移、状态呼吸）也随之停止
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (pref === "reduce") root.dataset.motion = "reduce";
    else delete root.dataset.motion;
  }, [pref]);
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion={reducedMotion}>{children}</MotionConfig>
    </LazyMotion>
  );
}
