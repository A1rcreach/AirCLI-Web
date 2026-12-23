import type { MessageKey } from "../../i18n/locale";
import { topicCategoryKey } from "../../primitive/status";

/** 主题给人看的名字：按大类本地化（如 cert.expiring → 证书、notify.spoke.overflow → 通知外送），主题原文留给悬停提示 */
export function topicLabel(topic: string, t: (key: MessageKey) => string): string {
  const key = topicCategoryKey(topic);
  return key ? t(key) : topic;
}
