import { useEffect } from "react";
import { installSoundscape } from "./delegate";

/** 在应用根层安装全局交互声景监听（不渲染任何节点）。 */
export function SoundscapeEffects() {
  useEffect(() => installSoundscape(), []);
  return null;
}
