import type { MessageKey } from "../i18n/locale";
import type { DenialReason } from "./model";

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

/** 把拒绝原因变成给人看的一句话。界面上不可用的操作必须显示它，不能静默隐藏。 */
export function describeDenial(reason: DenialReason, t: Translate): string {
  switch (reason.kind) {
    case "offline":
      return t("access.denied.offline");
    case "read-only":
      return t("access.denied.readOnly");
    case "locked":
      return t("access.denied.locked");
    case "missing-permission":
      return t("access.denied.permission", { permission: reason.permission, roles: reason.roles.join(" + ") });
  }
}
