import { messages, type Text } from "../contract/contract";
import type { Locale } from "./locale";

/**
 * 后端产生的给人看的文字（通知的标题与正文、权限说明的每一步、原因码）：后端只发文案键与参数（契约 `Text {key, args}`），
 * 中英文文本在契约的 `messages` 里，按界面语言渲染；前端不显示后端的英文句子，也不自己另写一份。
 */
export type BackendText = Text;

const CATALOG: ReadonlyMap<string, { readonly en: string; readonly "zh-CN": string }> = new Map(messages.map((m) => [m.key, m.text]));

/** 契约里有没有这个键 */
export function hasBackendMessage(key: string): boolean {
  return CATALOG.has(key);
}

/** 渲染一段后端文字：{name} 占位符换成参数；契约里没有的键（比后端旧的网页不会出现，契约一致才渲染应用）原样显示键名；key 为空是“没有文字”。 */
export function renderBackendText(locale: Locale, text: BackendText): string {
  if (!text.key) return "";
  const template = CATALOG.get(text.key)?.[locale] ?? text.key;
  const args = text.args ?? {};
  return template.replace(/\{(\w+)\}/g, (match, name: string) => args[name] ?? match);
}
