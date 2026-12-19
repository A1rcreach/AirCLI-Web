import { useEffect } from "react";
import { getThemeManifest } from "./theme";
import { useTheme } from "./theme-context";
import { installStageParallax } from "../primitive/stage-parallax";
import { installLightOrchestration } from "../primitive/light-orchestration";

/** 按当前主题的 StagePreset 在应用根层按需安装视差景深与光影交互编排（不渲染任何节点）。 */
export function StageEffects() {
  const { theme } = useTheme();
  const { parallax, lightFollow } = getThemeManifest(theme).stagePreset;

  useEffect(() => {
    const cleanups: Array<() => void> = [];
    if (parallax) cleanups.push(installStageParallax());
    if (lightFollow) cleanups.push(installLightOrchestration());
    return () => {
      for (const off of cleanups) off();
    };
  }, [parallax, lightFollow]);

  return null;
}
