import { useLayoutEffect, useMemo, type ReactNode } from "react";
import { useSetSetting, useSettingValue } from "../settings";
import { detectLocale, isLocale, translate, type Locale } from "./locale";
import { I18nContext } from "./i18n-context";

/** 界面语言来自配置项 ui.locale（auto = 按浏览器语言）；forced 只给测试固定语言。 */
export function I18nProvider({ children, forced }: { children: ReactNode; forced?: Locale }) {
  const setting = String(useSettingValue("ui.locale", "auto"));
  const setSetting = useSetSetting();
  const locale: Locale = forced ?? (isLocale(setting) ? setting : detectLocale(globalThis.navigator?.languages ?? []));

  useLayoutEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo(
    () => ({
      locale,
      setLocale: (next: Locale) => void setSetting("ui.locale", next).catch(() => undefined),
      t: (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate(locale, key, vars),
    }),
    [locale, setSetting],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
