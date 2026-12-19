import { createStorageStore, jsonCodec, STORAGE_KEYS, useStorageValue } from "../primitive/storage";

export const APPEARANCE_THEMES = ["dark", "light", "glass", "system"] as const;
export type AppearanceThemeChoice = (typeof APPEARANCE_THEMES)[number];

export const APPEARANCE_DENSITIES = ["comfortable", "compact"] as const;
export type AppearanceDensityChoice = (typeof APPEARANCE_DENSITIES)[number];

export const APPEARANCE_MOTIONS = ["system", "reduce"] as const;
export type AppearanceMotionChoice = (typeof APPEARANCE_MOTIONS)[number];

export type AppearanceLocaleChoice = "zh-CN" | "en";

export interface AppearancePrefs {
  readonly theme?: AppearanceThemeChoice;
  readonly density?: AppearanceDensityChoice;
  readonly motion?: AppearanceMotionChoice;
  readonly locale?: AppearanceLocaleChoice;
}

const EMPTY_PREFS: AppearancePrefs = {};

function validatePrefs(raw: unknown): AppearancePrefs | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const next: {
    theme?: AppearanceThemeChoice;
    density?: AppearanceDensityChoice;
    motion?: AppearanceMotionChoice;
    locale?: AppearanceLocaleChoice;
  } = {};
  if (typeof obj.theme === "string" && (APPEARANCE_THEMES as readonly string[]).includes(obj.theme)) {
    next.theme = obj.theme as AppearanceThemeChoice;
  }
  if (typeof obj.density === "string" && (APPEARANCE_DENSITIES as readonly string[]).includes(obj.density)) {
    next.density = obj.density as AppearanceDensityChoice;
  }
  if (typeof obj.motion === "string" && (APPEARANCE_MOTIONS as readonly string[]).includes(obj.motion)) {
    next.motion = obj.motion as AppearanceMotionChoice;
  }
  if (obj.locale === "zh-CN" || obj.locale === "en") {
    next.locale = obj.locale;
  }
  return next;
}

export const appearancePrefsStore = createStorageStore<AppearancePrefs>({
  key: STORAGE_KEYS.appearancePrefs,
  fallback: EMPTY_PREFS,
  codec: jsonCodec<AppearancePrefs>({ version: 1, validate: validatePrefs }),
});

export function useAppearancePrefs(): AppearancePrefs {
  return useStorageValue(appearancePrefsStore);
}

export function patchAppearancePrefs(patch: Partial<AppearancePrefs>): void {
  appearancePrefsStore.set((prev) => ({ ...prev, ...patch }));
}

export function resetAppearancePrefs(): void {
  appearancePrefsStore.remove();
}
