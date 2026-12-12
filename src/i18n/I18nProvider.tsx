import { useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { detectLocale, LOCALE_STORAGE_KEY, translate, type Locale } from "./locale";
import { I18nContext } from "./i18n-context";

export function I18nProvider({ children, initial }: { children: ReactNode; initial?: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(
    () => initial ?? detectLocale(globalThis.localStorage?.getItem(LOCALE_STORAGE_KEY), globalThis.navigator?.languages ?? []),
  );

  useLayoutEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo(
    () => ({
      locale,
      setLocale: (next: Locale) => {
        globalThis.localStorage?.setItem(LOCALE_STORAGE_KEY, next);
        setLocaleState(next);
      },
      t: (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate(locale, key, vars),
    }),
    [locale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
