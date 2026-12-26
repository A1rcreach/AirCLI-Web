import { appearancePrefsStore } from "../primitive/appearance-prefs";
import { readSettingsCache } from "../settings";
import { detectLocale, isLocale, type Locale } from "./locale";

/** 与界面 ui.locale 同一条规则：已选语言优先，auto 再按浏览器；设置尚未生效时跟外观偏好。 */
export function currentUiLocale(): Locale {
  const cached = readSettingsCache()?.snapshot.values["ui.locale"];
  if (isLocale(cached)) return cached;
  if (cached === "auto") return detectLocale(globalThis.navigator?.languages ?? []);
  const appearance = appearancePrefsStore.get().locale;
  if (isLocale(appearance)) return appearance;
  return detectLocale(globalThis.navigator?.languages ?? []);
}
