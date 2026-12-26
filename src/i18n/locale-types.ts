import { includesLiteral } from "../primitive/includes-literal";
import type { ZhCNMessageKey } from "./messages/zh-CN";
import type { DevMessageKey } from "./messages/dev";

export const LOCALES = ["zh-CN", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export type MessageKey = ZhCNMessageKey | DevMessageKey;
export type Messages = Record<MessageKey, string>;
export type MessageVars = Record<string, string | number>;
export type TranslateFn = (key: MessageKey, vars?: MessageVars) => string;

/** 给定前后缀，从 MessageKey 中提取所有合法中间段，用于在编译期穷举校验动态拼接键 */
export type KeySuffix<P extends string, E extends string = ""> =
  Extract<MessageKey, `${P}${string}${E}`> extends `${P}${infer S}${E}` ? S : never;

export function isLocale(value: unknown): value is Locale {
  return includesLiteral(LOCALES, value);
}

/** ui.locale 为 auto 时：浏览器语言以 zh 开头用中文，其余用英文。 */
export function detectLocale(languages: readonly string[]): Locale {
  return languages.some((l) => l.toLowerCase().startsWith("zh")) || languages.length === 0 ? "zh-CN" : "en";
}
