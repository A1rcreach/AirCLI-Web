import { useI18n } from "../../i18n/i18n-context";
import { formatBytes } from "../../i18n/format";
import { tKey } from "../../i18n/locale";
import { useSettingValue } from "../../settings";
import { FINDING_KINDS } from "./model";
import { valueKind, type ValueKind } from "./series";
import { includesLiteral } from "../../primitive/includes-literal";

/** 认得的判定规则（R1–R8、pending、group）：写进 monitor.rule.<规则> 的文案；别的原样显示 */
const RULES = ["R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "pending", "group"] as const;

export function useRuleLabel(): (rule: string) => string {
  const { t } = useI18n();
  return (rule) => (includesLiteral(RULES, rule) ? tKey(t, "monitor.rule.", rule) : rule);
}

/** 认得的发现类别的名字；未知类别原样显示 */
export function useFindingKindLabel(): (kind: string) => string {
  const { t } = useI18n();
  return (kind) => (includesLiteral(FINDING_KINDS, kind) ? tKey(t, "monitor.kind.", kind) : kind);
}

/** 认得的指标（后端 domain/monitor Metrics）：名字写进 monitor.metric.<指标>；新指标原样显示 */
const METRICS = ["cpu", "memory", "pids", "io_read", "io_write", "net_rx", "net_tx", "restarts", "up", "running"] as const;

export function useMetricLabel(): (metric: string) => string {
  const { t } = useI18n();
  return (metric) => (includesLiteral(METRICS, metric) ? tKey(t, "monitor.metric.", metric) : metric);
}

/**
 * 一个值在页面上的写法（按指标的单位与是不是计数器）：cores 写成占一个核的百分比，bytes 按 ui.byte_unit，
 * 计数器的折叠值是每秒速率（字节写成 …/s，次数写成每分钟），bool 写成运行 / 停止。
 */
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

/** 单位给人看的名字（告警阈值旁的提示：阈值按指标原单位填，cores 是核数、bytes 是字节） */
export function useUnitLabel(): (unit: string) => string {
  const { t } = useI18n();
  const UNITS = ["cores", "bytes", "count", "bool"] as const;
  return (unit) => (includesLiteral(UNITS, unit) ? tKey(t, "monitor.unit.", unit) : unit);
}
