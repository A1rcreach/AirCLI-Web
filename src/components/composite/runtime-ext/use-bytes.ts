import { useI18n } from "../../../i18n/i18n-context";
import { formatBytes } from "../../../i18n/format";
import { useSettingValue } from "../../../settings";

/** 字节量按用户的 ui.byte_unit 格式化。 */
export function useBytes(): (n: number) => string {
  const { locale } = useI18n();
  const unit = useSettingValue<string>("ui.byte_unit", "iec") === "si" ? "si" : "iec";
  return (n) => formatBytes(locale, n, unit);
}
