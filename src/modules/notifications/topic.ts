import type { MessageKey } from "../../i18n/locale";

/** 通知主题的大类（主题的第一段），各有界面上的名字；不认识的大类显示主题原文 */
const CATEGORIES = ["access", "cert", "control", "gateway", "journal", "monitor", "secret", "service"] as const;
type Category = (typeof CATEGORIES)[number];

/** 主题给人看的名字：按大类本地化（如 cert.expiring → 证书），主题原文留给悬停提示 */
export function topicLabel(topic: string, t: (key: MessageKey) => string): string {
  const head = topic.split(".")[0] ?? "";
  return (CATEGORIES as readonly string[]).includes(head) ? t(("inbox.topic." + (head as Category)) as MessageKey) : topic;
}
