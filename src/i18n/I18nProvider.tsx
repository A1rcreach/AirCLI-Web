import { useLayoutEffect, useMemo, type ReactNode } from "react";
import { useSetSetting, useSettingsState, useSettingValue } from "../settings";
import { patchAppearancePrefs } from "../primitive/appearance-prefs";
import { useAppearancePrefs } from "../runtime/appearance-prefs";
import { createFormatter, type TimePrefs } from "./format";
import { detectLocale, hasMessage, isLocale, translate, type Locale } from "./locale";
import { I18nContext } from "./i18n-context";
import { renderBackendText, type BackendText } from "./backend-text";

/** 界面语言来自配置项 ui.locale（auto = 按浏览器语言）；forced 只给测试固定语言。 */
export function I18nProvider({ children, forced }: { children: ReactNode; forced?: Locale }) {
  const settingsState = useSettingsState();
  const rawSetting = String(useSettingValue("ui.locale", "auto"));
  const localPrefs = useAppearancePrefs();
  const setting = settingsState.status === "live" ? rawSetting : (localPrefs.locale ?? rawSetting);
  const setSetting = useSetSetting();
  const zone = String(useSettingValue("ui.time_zone", "local")) === "UTC" ? "UTC" : "local";
  const style = String(useSettingValue("ui.time_format", "locale")) === "iso" ? "iso" : "locale";
  const relative = useSettingValue("ui.time_relative", true);
  const locale: Locale = forced ?? (isLocale(setting) ? setting : detectLocale(globalThis.navigator?.languages ?? []));

  useLayoutEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo(() => {
    const format = createFormatter(locale, { zone, style, relative } satisfies TimePrefs);
    return {
      locale,
      format,
      setLocale: (next: Locale) => {
        patchAppearancePrefs({ locale: next });
        void setSetting("ui.locale", next).catch(() => undefined);
      },
      t: (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate(locale, key, vars),
      tOr: (key: string, fallback: string, vars?: Record<string, string | number>) => (hasMessage(locale, key) ? translate(locale, key, vars) : fallback),
      text: (text: BackendText) => renderBackendText(locale, text, format),
    };
  }, [locale, zone, style, relative, setSetting]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
