import { appearancePrefsStore, type AppearancePrefs } from "../primitive/appearance-prefs";
import { useStorageValue } from "./storage";

export function useAppearancePrefs(): AppearancePrefs {
  return useStorageValue(appearancePrefsStore);
}
