import { useI18n } from "../../i18n/i18n-context";
import { formatBytes } from "../../i18n/format";
import type { MessageKey } from "../../i18n/locale";
import { useSettingValue } from "../../settings";
import type { Phase } from "./source";

export function usePhaseLabel(): (phase: Phase) => string {
  const { t } = useI18n();
  return (phase) => t(("services.phase." + phase) as MessageKey);
}

export function useOriginLabel(): (origin: string) => string {
  const { t } = useI18n();
  return (origin) => (origin === "managed" || origin === "adopted" || origin === "registered" ? t(("services.origin." + origin) as MessageKey) : origin);
}

/** 字节量按用户的 ui.byte_unit */
export function useBytes(): (n: number) => string {
  const { locale } = useI18n();
  const unit = useSettingValue<string>("ui.byte_unit", "iec") === "si" ? "si" : "iec";
  return (n) => formatBytes(locale, n, unit);
}
