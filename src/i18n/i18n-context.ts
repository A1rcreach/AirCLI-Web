import { createContext, useContext } from "react";
import type { Formatter } from "./format";
import type { Locale, MessageKey } from "./locale";

export interface I18nState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  /** 日期时间与相对时间，按 ui.time_zone / ui.time_format / ui.time_relative 显示 */
  format: Formatter;
}

export const I18nContext = createContext<I18nState | null>(null);

export function useI18n(): I18nState {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n 必须在 I18nProvider 内使用");
  return value;
}
