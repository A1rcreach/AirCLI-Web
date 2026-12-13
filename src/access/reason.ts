import type { MessageKey } from "../i18n/locale";
import type { Cause } from "./model";

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** 不可用原因 → 给人看的一句话；界面上不可用的操作必须显示它，不能静默隐藏。 */
export function describeCause(cause: Cause, t: Translate): string {
  switch (cause.kind) {
    case "offline":
      return t("access.cause.offline");
    case "read-only":
      return t("access.cause.readOnly");
    case "policy":
      return t(("access.reason." + (cause.code ?? "no-rule")) as MessageKey);
  }
}
