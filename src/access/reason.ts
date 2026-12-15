import type { BackendText } from "../i18n/backend-text";
import type { MessageKey } from "../i18n/locale";
import type { Cause } from "./model";

interface Texts {
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  text: (text: BackendText) => string;
}

/** 原因码 → 契约 messages 里 reason.<码> 的文本 */
export function reasonText(code: string, i18n: Pick<Texts, "text">): string {
  return i18n.text({ key: "reason." + code });
}

/** 不可用原因 → 给人看的一句话；界面上不可用的操作必须显示它，不能静默隐藏。策略原因的文本来自契约（reason.<码>）。 */
export function describeCause(cause: Cause, i18n: Texts): string {
  switch (cause.kind) {
    case "offline":
      return i18n.t("access.cause.offline");
    case "read-only":
      return i18n.t("access.cause.readOnly");
    case "policy":
      return reasonText(cause.code ?? "no-rule", i18n);
  }
}
