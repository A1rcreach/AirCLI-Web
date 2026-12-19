import { playCue, type SoundCue } from "./engine";
import { readSoundscapeEnabled } from "./preference";

export { playCue, SOUND_CUES, type SoundCue } from "./engine";
export { readSoundscapeEnabled, setSoundscapeEnabled, SOUNDSCAPE_STORAGE_KEY } from "./preference";
export { SoundscapeEffects } from "./SoundscapeEffects";
export { useSoundscape } from "./use-soundscape";

/** 仅在用户主动开启交互微音效时播放合成触感微音；关闭状态零开销直接返回 false。 */
export function playUiSound(cue: SoundCue): boolean {
  if (!readSoundscapeEnabled()) return false;
  return playCue(cue);
}
