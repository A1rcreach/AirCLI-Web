import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSetSetting, useSettingsState, useSettingValue } from "../settings";
import { patchAppearancePrefs } from "../primitive/appearance-prefs";
import { useAppearancePrefs } from "../runtime/appearance-prefs";
import { createFormatter, type TimePrefs } from "./format";
import { detectLocale, hasMessage, isLocale, translate, type Locale } from "./locale";
import { ensureCatalog, hasCatalog, resolveBootstrapLocale } from "./catalog-registry";
import { I18nContext } from "./i18n-context";
import { renderBackendText, type BackendText } from "./backend-text";

function resolveDesiredLocale(
  forced: Locale | undefined,
  settingsLive: boolean,
  rawSetting: string,
  localLocale: string | undefined,
): Locale {
  if (forced) return forced;
  const setting = settingsLive ? rawSetting : (localLocale ?? rawSetting);
  return isLocale(setting) ? setting : detectLocale(globalThis.navigator?.languages ?? []);
}

/** 界面语言来自配置项 ui.locale（auto = 按浏览器语言）；forced 只给测试固定语言。 */
export function I18nProvider({ children, forced }: { children: ReactNode; forced?: Locale }) {
  const settingsState = useSettingsState();
  const rawSetting = String(useSettingValue("ui.locale", "auto"));
  const localPrefs = useAppearancePrefs();
  const setSetting = useSetSetting();
  const zone = String(useSettingValue("ui.time_zone", "local")) === "UTC" ? "UTC" : "local";
  const style = String(useSettingValue("ui.time_format", "locale")) === "iso" ? "iso" : "locale";
  const relative = useSettingValue("ui.time_relative", true);

  const desired = resolveDesiredLocale(
    forced,
    settingsState.status === "live",
    rawSetting,
    localPrefs.locale,
  );

  // 已提交语言：仅在对应词典 ready 后推进，切换期间继续用旧语言渲染（不闪 key / 不闪回退语）
  const [locale, setLocaleState] = useState<Locale>(() => {
    const boot = resolveBootstrapLocale();
    if (hasCatalog(desired)) return desired;
    if (hasCatalog(boot)) return boot;
    return desired;
  });

  // 单调代次守卫：防止快速连切语言（如 zh-CN -> en -> zh-CN）时慢分包迟到覆盖最新意图
  const requestSeqRef = useRef(0);

  useEffect(() => {
    if (desired === locale && hasCatalog(desired)) {
      requestSeqRef.current += 1;
      return;
    }
    const seq = ++requestSeqRef.current;
    void ensureCatalog(desired)
      .then(() => {
        if (requestSeqRef.current === seq) setLocaleState(desired);
      })
      .catch(() => undefined);
    return () => {
      if (requestSeqRef.current === seq) requestSeqRef.current += 1;
    };
  }, [desired, locale]);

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
        const seq = ++requestSeqRef.current;
        void ensureCatalog(next)
          .then(() => {
            if (requestSeqRef.current === seq) setLocaleState(next);
          })
          .catch(() => undefined);
      },
      t: (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate(locale, key, vars),
      tOr: (key: string, fallback: string, vars?: Record<string, string | number>) =>
        hasMessage(locale, key) ? translate(locale, key, vars) : fallback,
      text: (text: BackendText) => renderBackendText(locale, text, format),
    };
  }, [locale, zone, style, relative, setSetting]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
