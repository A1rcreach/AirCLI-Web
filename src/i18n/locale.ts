import { zhCN } from "./messages/zh-CN";
import { en } from "./messages/en";
import { devEn, devZhCN } from "./messages/dev";

export const LOCALES = ["zh-CN", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export type MessageKey = keyof typeof zhCN | keyof typeof devZhCN;
export type Messages = Record<MessageKey, string>;

/** 开发模式文案只在开发构建并入；生产目录里没有这些键（translate 对缺键回退键名） */
export const CATALOGS: Record<Locale, Messages> = import.meta.env.DEV ? { "zh-CN": { ...zhCN, ...devZhCN }, en: { ...en, ...devEn } } : ({ "zh-CN": zhCN, en } as Record<Locale, Messages>);

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** ui.locale 为 auto 时：浏览器语言以 zh 开头用中文，其余用英文。 */
export function detectLocale(languages: readonly string[]): Locale {
  return languages.some((l) => l.toLowerCase().startsWith("zh")) || languages.length === 0 ? "zh-CN" : "en";
}

/** 这个语言（或回退的中文）有没有这条文案：按声明动态拼出来的键（后端声明的扩展名、参数名）先问再取，没有就显示后端的名字 */
export function hasMessage(locale: Locale, key: string): key is MessageKey {
  return key in CATALOGS[locale] || key in CATALOGS["zh-CN"];
}

/** 纯函数翻译：{name} 占位符替换；缺键时回退中文，再回退键名本身。 */
export function translate(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const template = CATALOGS[locale][key] ?? CATALOGS["zh-CN"][key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}
