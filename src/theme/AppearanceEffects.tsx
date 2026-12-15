import { useLayoutEffect } from "react";
import { useSettingValue } from "../settings";

/** 把配置项 ui.font_scale（百分比）和 ui.density 落到 <html>：--font-scale 缩放全部字号令牌，data-density 收紧表格行距。 */
export function AppearanceEffects() {
  const scale = useSettingValue("ui.font_scale", 100);
  const density = String(useSettingValue("ui.density", "comfortable")) === "compact" ? "compact" : "comfortable";
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--font-scale", String(scale / 100));
    root.dataset.density = density;
  }, [scale, density]);
  return null;
}
