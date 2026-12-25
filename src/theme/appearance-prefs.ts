import { createStorageStore, jsonCodec, STORAGE_KEYS, useStorageValue } from "../primitive/storage";
import { includesLiteral } from "../primitive/includes-literal";
import { THEMES, type ThemeName } from "../primitive/theme/types";

export const APPEARANCE_THEMES = [...THEMES, "system"] as const;
export type AppearanceThemeChoice = ThemeName | "system";

export function isAppearanceThemeChoice(value: unknown): value is AppearanceThemeChoice {
  return includesLiteral(APPEARANCE_THEMES, value);
}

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
  if (isAppearanceThemeChoice(obj.theme)) {
    next.theme = obj.theme;
  }
  if (includesLiteral(APPEARANCE_DENSITIES, obj.density)) {
    next.density = obj.density as AppearanceDensityChoice;
  }
  if (includesLiteral(APPEARANCE_MOTIONS, obj.motion)) {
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
