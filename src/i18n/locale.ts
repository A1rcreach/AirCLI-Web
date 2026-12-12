import { zhCN } from "./messages/zh-CN";
import { en } from "./messages/en";

export const LOCALES = ["zh-CN", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export type MessageKey = keyof typeof zhCN;
export type Messages = Record<MessageKey, string>;
export const LOCALE_STORAGE_KEY = "aircreach.locale";

export const CATALOGS: Record<Locale, Messages> = { "zh-CN": zhCN, en };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** 首次访问：存储里有就用存储；否则浏览器语言以 zh 开头用中文，其余用英文。 */
export function detectLocale(stored: string | null | undefined, languages: readonly string[]): Locale {
  if (isLocale(stored)) return stored;
  return languages.some((l) => l.toLowerCase().startsWith("zh")) || languages.length === 0 ? "zh-CN" : "en";
}

/** 纯函数翻译：{name} 占位符替换；缺键时回退中文，再回退键名本身。 */
export function translate(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const template = CATALOGS[locale][key] ?? CATALOGS["zh-CN"][key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}
