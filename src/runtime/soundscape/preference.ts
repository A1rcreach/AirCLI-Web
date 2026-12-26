import { STORAGE_KEYS, createStorageStore, enumCodec } from "../../primitive/storage";

/**
 * 声景开关偏好：纯本机交互偏好，经 src/primitive/storage 持久化，绝不写入后端设置（后端只接受契约内登记的设置键）。
 * 默认静音：声音反馈属于主动开启的体验，避免在办公环境里突然出声。
 */

export const SOUNDSCAPE_STORAGE_KEY = STORAGE_KEYS.soundscapeEnabled;
export const SOUNDSCAPE_DEFAULT_ENABLED = false;

const soundscapeStore = createStorageStore<"on" | "off">({
  key: SOUNDSCAPE_STORAGE_KEY,
  fallback: SOUNDSCAPE_DEFAULT_ENABLED ? "on" : "off",
  codec: enumCodec(["on", "off"] as const),
});

export function readSoundscapeEnabled(): boolean {
  return soundscapeStore.get() === "on";
}

export function setSoundscapeEnabled(enabled: boolean): void {
  soundscapeStore.set(enabled ? "on" : "off");
}

export function subscribeSoundscape(listener: () => void): () => void {
  return soundscapeStore.subscribe(listener);
}

/** 仅供测试：清掉内存态 */
export function resetSoundscapePreference(): void {
  soundscapeStore.reload();
}
