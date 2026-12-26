import { useCallback, useSyncExternalStore } from "react";
import { playCue, type SoundCue } from "./engine";
import { readSoundscapeEnabled, setSoundscapeEnabled, subscribeSoundscape, SOUNDSCAPE_DEFAULT_ENABLED } from "./preference";

/** 响应式声景偏好：设置面板与任何需要即时反馈的地方共用同一份本机状态。 */
export function useSoundscape(): { enabled: boolean; setEnabled: (enabled: boolean) => void; preview: (cue?: SoundCue) => void } {
  const enabled = useSyncExternalStore(subscribeSoundscape, readSoundscapeEnabled, () => SOUNDSCAPE_DEFAULT_ENABLED);
  const setEnabled = useCallback((next: boolean) => setSoundscapeEnabled(next), []);
  // 试听不受静音限制：用户点“试听”就是想听到声音
  const preview = useCallback((cue: SoundCue = "toggle") => {
    playCue(cue);
  }, []);
  return { enabled, setEnabled, preview };
}
