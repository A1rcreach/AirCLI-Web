import type { MessageParamKind, Text } from "../contract/contract";
import { getContractMessages } from "../contract/catalog/messages-registry";
import { createFormatter, formatDuration, type Formatter } from "./format";
import type { Locale } from "./locale";
import { fromUnixMillis } from "../primitive/time";

/**
 * 后端产生的给人看的文字（通知的标题与正文、权限说明的每一步、原因码、错误详情 err.detail.*、成功回执 result.*、采纳说明与候选原因）：后端只发文案键与参数（契约 `Text {key, args}`），
 * 中英文文本在契约的 `messages` 里，按界面语言渲染；前端不显示后端的英文句子，也不自己另写一份。
 * 参数带类型（契约 `messages[].params[].kind`）：time 是 UTC 的 RFC3339，按用户的时间偏好经 Formatter 显示；
 * duration 是整数秒，按语言显示成时长；text 原样代入。
 */
export type BackendText = Text;

interface Entry {
  readonly text: { readonly en: string; readonly "zh-CN": string };
  readonly kinds: ReadonlyMap<string, MessageParamKind>;
}

let catalogCache: ReadonlyMap<string, Entry> | undefined;
let catalogSource: ReturnType<typeof getContractMessages>;

const EMPTY_CATALOG: ReadonlyMap<string, Entry> = new Map();

function getCatalog(): ReadonlyMap<string, Entry> {
  const messages = getContractMessages();
  if (!messages) return catalogCache ?? EMPTY_CATALOG;
  if (catalogCache && catalogSource === messages) return catalogCache;
  catalogSource = messages;
  catalogCache = new Map(
    messages.map((m) => [m.key, { text: m.text, kinds: new Map(m.params.map((p) => [p.name, p.kind])) }]),
  );
  return catalogCache;
}

/** 一个参数按类型变成要显示的文字；值不合类型（后端不会发）就原样显示。 */
function formatArg(kind: MessageParamKind | undefined, value: string, locale: Locale, format: Formatter): string {
  if (kind === "time") {
    const ms = Date.parse(value);
    return Number.isNaN(ms) ? value : format.dateTime(fromUnixMillis(ms));
  }
  if (kind === "duration") return /^\d+$/.test(value) ? formatDuration(locale, Number(value)) : value;
  return value;
}

/** 没有文字的后端文案（能力允许、没有原因） */
export const NO_BACKEND_TEXT: BackendText = { key: "" };

/** 有键就按目录渲染，否则用界面自己的兜底句 */
export function showBackendText(text: BackendText | undefined | null, render: (t: BackendText) => string, fallback = ""): string {
  return text?.key ? render(text) : fallback;
}

/** 契约里有没有这个键 */
export function hasBackendMessage(key: string): boolean {
  return getCatalog().has(key);
}

/** 界面要显示的错误详情：ControlError 带 text 时按契约渲染，否则用 Error.message */
export function errorDetail(err: unknown, render: (text: BackendText) => string): string {
  if (err && typeof err === "object" && "text" in err) {
    const text = (err as { text?: BackendText | null }).text;
    if (text?.key) return render(text);
  }
  return err instanceof Error ? err.message : String(err);
}

/**
 * 渲染一段后端文字：{name} / {name:kind} 占位符换成按类型格式化的参数；契约里没有的键（比后端旧的网页不会出现，契约一致才渲染应用）原样显示键名；
 * key 为空是“没有文字”。format 是界面的时间格式化入口（I18nProvider 按用户偏好建的那个），缺省用默认偏好。
 */
export function renderBackendText(locale: Locale, text: BackendText, format: Formatter = createFormatter(locale)): string {
  if (!text.key) return "";
  const entry = getCatalog().get(text.key);
  const template = entry?.text[locale] ?? text.key;
  const args = text.args ?? {};
  return template.replace(/\{(\w+)(?::\w+)?\}/g, (match, name: string) => {
    const value = args[name];
    return value === undefined ? match : formatArg(entry?.kinds.get(name), value, locale, format);
  });
}
