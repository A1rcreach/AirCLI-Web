import { useI18n } from "../../i18n/i18n-context";
import { formatBytes } from "../../i18n/format";
import { tKey } from "../../i18n/locale";
import { useSettingValue } from "../../settings";
import { valueKind, type ValueKind } from "./series";
import { includesLiteral } from "../../primitive/includes-literal";

/** 认得的指标（后端 domain/monitor Metrics）：名字写进 monitor.metric.<指标>；新指标原样显示 */
const METRICS = ["cpu", "memory", "pids", "io_read", "io_write", "net_rx", "net_tx", "restarts", "up", "running"] as const;

export function useMetricLabel(): (metric: string) => string {
  const { t } = useI18n();
  return (metric) => (includesLiteral(METRICS, metric) ? tKey(t, "monitor.metric.", metric) : metric);
}

export function useMeasure(): (value: number, unit: string, counter: boolean) => string {
  const { t, locale } = useI18n();
  const byteUnit = useSettingValue<string>("ui.byte_unit", "iec") === "si" ? "si" : "iec";
  const nf = (d: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: d });
  const by: Record<ValueKind, (v: number) => string> = {
    percent: (v) => nf(1).format(v * 100) + "%",
    bytes: (v) => formatBytes(locale, v, byteUnit),
    bytesRate: (v) => formatBytes(locale, v, byteUnit) + "/s",
    count: (v) => nf(2).format(v),
    countRate: (v) => t("monitor.measure.perMinute", { n: nf(2).format(v * 60) }),
    bool: (v) => (v >= 1 ? t("monitor.measure.up") : t("monitor.measure.down")),
  };
  return (value, unit, counter) => by[valueKind(unit, counter)](value);
}

export function useUnitLabel(): (unit: string) => string {
  const { t } = useI18n();
  const UNITS = ["cores", "bytes", "count", "bool"] as const;
  return (unit) => (includesLiteral(UNITS, unit) ? tKey(t, "monitor.unit.", unit) : unit);
}
