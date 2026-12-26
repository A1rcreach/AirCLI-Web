import { getCatalog } from "./catalog-registry";
import {
  detectLocale,
  isLocale,
  LOCALES,
  type KeySuffix,
  type Locale,
  type MessageKey,
  type Messages,
  type MessageVars,
  type TranslateFn,
} from "./locale-types";

export {
  detectLocale,
  isLocale,
  LOCALES,
  type KeySuffix,
  type Locale,
  type MessageKey,
  type Messages,
  type MessageVars,
  type TranslateFn,
};

/** 运行时判断任意字符串是否是已知文案键（含开发文案键）；中英文目录键集合由单测锁死一致，命中任一已装载目录即可。 */
export function isMessageKey(key: string): key is MessageKey {
  for (const loc of LOCALES) {
    const catalog = getCatalog(loc);
    if (catalog !== undefined) return key in catalog;
  }
  return false;
}

/**
 * 受限模板字面量翻译：在编译期校验 `${prefix}${part}${suffix}` 的每个联合分支均属于 MessageKey，
 * 彻底消除 `("prefix." + x) as MessageKey` 强转。
 */
export function tKey<P extends string, S extends KeySuffix<P>>(t: TranslateFn, prefix: P, part: S, vars?: MessageVars): string;
export function tKey<P extends string, S extends KeySuffix<P, E>, E extends string>(t: TranslateFn, prefix: P, part: S, suffix: E, vars?: MessageVars): string;
export function tKey(
  t: TranslateFn,
  prefix: string,
  part: string,
  suffixOrVars?: string | MessageVars,
  maybeVars?: MessageVars,
): string {
  const suffix = typeof suffixOrVars === "string" ? suffixOrVars : "";
  const vars = typeof suffixOrVars === "string" ? maybeVars : suffixOrVars;
  const key = `${prefix}${part}${suffix}`;
  return isMessageKey(key) ? t(key, vars) : key;
}

/** 这个语言（或回退的中文）有没有这条文案：按声明动态拼出来的键先问再取，没有就显示后端的名字 */
export function hasMessage(locale: Locale, key: string): key is MessageKey {
  const primary = getCatalog(locale);
  if (primary && key in primary) return true;
  const fallback = getCatalog("zh-CN");
  return Boolean(fallback && key in fallback);
}

/** 纯函数翻译：{name} 占位符替换；缺键时回退中文目录，再回退键名本身。 */
export function translate(locale: Locale, key: MessageKey, vars?: MessageVars): string {
  const primary = getCatalog(locale);
  const fallback = locale === "zh-CN" ? undefined : getCatalog("zh-CN");
  const template = primary?.[key] ?? fallback?.[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}
