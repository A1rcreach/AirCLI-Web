/**
 * 服务指标采集与时序（后端 control/domain/monitor 的三层：采集适配 → 配置编排 → 查询与告警）在前端的模型：
 * 采集目录（service.monitor.catalog：有哪些指标、折叠方式、比较符与系统设置给出的上下限）、
 * 服务的采集配置与告警规则（service.update 的 monitor.collect / monitor.alerts）、
 * 统一时序查询（service.monitor.query，页面与告警读同一份序列）与正在触发的告警（service.monitor.alerts）。
 * 这里只有类型与纯函数；时间统一为 Unix 秒（后端是毫秒，换算在 source.ts）。
 */
import type { MonitorAlertRule as WireRule } from "../../contract/contract";

/** 一个指标（后端 MetricDesc）：unit 是 cores / bytes / count / bool；counter 只增不减（查询用 rate 折成每秒） */
export interface MetricDesc {
  name: string;
  unit: string;
  /** 来自哪一层采集：vitals（每个运行时都报的生命体征）或 sample（运行时可能取的资源样本） */
  source: string;
  counter: boolean;
}

/** 系统设置给出的采集上下限（monitor.collect.* 与后端常量） */
export interface CollectLimits {
  defaultIntervalSeconds: number;
  minIntervalSeconds: number;
  maxIntervalSeconds: number;
  defaultRetentionDays: number;
  maxRetentionDays: number;
  maxAlerts: number;
  maxForSeconds: number;
}

export interface MonitorCatalog {
  metrics: readonly MetricDesc[];
  /** 配置不指定指标时采集的那些 */
  defaultMetrics: readonly string[];
  aggs: readonly string[];
  ops: readonly string[];
  limits: CollectLimits;
}

/** 一个服务的采集配置：0 / 空表表示用系统默认（intervalSeconds、retentionDays、metrics） */
export interface CollectConfig {
  enabled: boolean;
  intervalSeconds: number;
  metrics: readonly string[];
  retentionDays: number;
}

/** 阈值告警规则：gauge 在最近 forSeconds 秒里每个点都越线才触发（0 = 最新一点）；counter 看窗口内的增量 */
export interface AlertRule {
  metric: string;
  op: string;
  threshold: number;
  forSeconds: number;
}

/** 正在触发的告警：measure 是判定时的值，since 是开始越线的时刻（Unix 秒） */
export interface FiringAlert {
  service: string;
  rule: AlertRule;
  measure: number;
  since: number;
}

export interface SeriesPoint {
  at: number;
  value: number;
}

export interface Series {
  metric: string;
  unit: string;
  points: readonly SeriesPoint[];
}

/** 一次时序查询：metrics 空 = 服务正在采集的指标；lastSeconds 是到现在的范围，stepSeconds 折叠步长，agg 折叠方式 */
export interface SeriesQuery {
  metrics: readonly string[];
  lastSeconds: number;
  stepSeconds: number;
  agg: string;
}

export interface SeriesAnswer {
  since: number;
  until: number;
  series: readonly Series[];
}

export const ALERT_OPS = [">", "<"] as const;

export const toRule = (r: WireRule): AlertRule => ({ metric: r.metric, op: r.op, threshold: r.threshold, forSeconds: r.for_seconds ?? 0 });
export const wireRule = (r: AlertRule): WireRule => ({ metric: r.metric, op: r.op, threshold: r.threshold, ...(r.forSeconds ? { for_seconds: r.forSeconds } : {}) });

/** 时序页的时间范围：每档的步长让一条曲线落在 120–170 个点 */
export const SERIES_RANGES = [
  { key: "1h", seconds: 3600, step: 30 },
  { key: "6h", seconds: 6 * 3600, step: 180 },
  { key: "24h", seconds: 86400, step: 600 },
  { key: "7d", seconds: 7 * 86400, step: 3600 },
] as const;
export type SeriesRange = (typeof SERIES_RANGES)[number]["key"];

export const emptyCollect = (): CollectConfig => ({ enabled: false, intervalSeconds: 0, metrics: [], retentionDays: 0 });

/** 配置在系统上下限下实际生效的样子（后端 Collect.Effective 的规则；最终以服务端为准） */
export function effectiveCollect(c: CollectConfig, catalog: MonitorCatalog): CollectConfig {
  const l = catalog.limits;
  const interval = Math.min(Math.max(c.intervalSeconds || l.defaultIntervalSeconds, l.minIntervalSeconds, 1), l.maxIntervalSeconds);
  const retention = Math.min(Math.max(c.retentionDays || l.defaultRetentionDays, 1), l.maxRetentionDays);
  return { enabled: c.enabled, intervalSeconds: interval, metrics: c.metrics.length ? c.metrics : catalog.defaultMetrics, retentionDays: retention };
}

export type CollectProblem = "interval" | "retention" | "metric";
export type AlertProblem = "metric" | "op" | "threshold" | "for" | "count";

/** 采集配置的即时校验（后端 Collect.Validate） */
export function collectProblem(c: CollectConfig, catalog: MonitorCatalog | null): CollectProblem | null {
  const maxInterval = catalog?.limits.maxIntervalSeconds ?? 3600;
  const maxRetention = catalog?.limits.maxRetentionDays ?? 90;
  if (!Number.isInteger(c.intervalSeconds) || c.intervalSeconds < 0 || c.intervalSeconds > maxInterval) return "interval";
  if (!Number.isInteger(c.retentionDays) || c.retentionDays < 0 || c.retentionDays > maxRetention) return "retention";
  if (catalog && c.metrics.some((m, i) => !catalog.metrics.some((d) => d.name === m) || c.metrics.indexOf(m) !== i)) return "metric";
  return null;
}

/** 告警规则的即时校验（后端 CheckAlerts）：返回第一条有问题的规则与问题 */
export function alertsProblem(rules: readonly AlertRule[], catalog: MonitorCatalog | null): { index: number; problem: AlertProblem } | null {
  const maxAlerts = catalog?.limits.maxAlerts ?? 16;
  const maxFor = catalog?.limits.maxForSeconds ?? 86400;
  if (rules.length > maxAlerts) return { index: maxAlerts, problem: "count" };
  for (const [index, r] of rules.entries()) {
    if (!r.metric || (catalog && !catalog.metrics.some((d) => d.name === r.metric))) return { index, problem: "metric" };
    if (!(ALERT_OPS as readonly string[]).includes(r.op)) return { index, problem: "op" };
    if (!Number.isFinite(r.threshold)) return { index, problem: "threshold" };
    if (!Number.isInteger(r.forSeconds) || r.forSeconds < 0 || r.forSeconds > maxFor) return { index, problem: "for" };
  }
  return null;
}

export const sameCollect = (a: CollectConfig, b: CollectConfig): boolean =>
  a.enabled === b.enabled && a.intervalSeconds === b.intervalSeconds && a.retentionDays === b.retentionDays && a.metrics.join("\0") === b.metrics.join("\0");

export const sameAlerts = (a: readonly AlertRule[], b: readonly AlertRule[]): boolean =>
  a.length === b.length && a.every((r, i) => r.metric === b[i]?.metric && r.op === b[i]?.op && r.threshold === b[i]?.threshold && r.forSeconds === b[i]?.forSeconds);

/** 规则读出来的样子（与后端 Alert.String 一致）："cpu > 0.9 for 300s" */
export const ruleText = (r: AlertRule): string => r.metric + " " + r.op + " " + String(r.threshold) + (r.forSeconds > 0 ? " for " + r.forSeconds + "s" : "");

/**
 * 一个时间范围要发的查询：一次查询只有一种折叠方式，gauge 取平均，counter 取每秒增量（rate），所以按种类拆成至多两条；
 * 指标按目录顺序排。metrics 是要看的指标（通常是服务实际采集的那些）。
 */
export function seriesQueries(metrics: readonly string[], catalog: readonly MetricDesc[], range: SeriesRange): SeriesQuery[] {
  const r = SERIES_RANGES.find((x) => x.key === range) ?? SERIES_RANGES[0];
  const ordered = catalog.filter((d) => metrics.includes(d.name));
  const gauges = ordered.filter((d) => !d.counter).map((d) => d.name);
  const counters = ordered.filter((d) => d.counter).map((d) => d.name);
  const q = (ms: string[], agg: string): SeriesQuery => ({ metrics: ms, lastSeconds: r.seconds, stepSeconds: r.step, agg });
  return [...(gauges.length ? [q(gauges, "avg")] : []), ...(counters.length ? [q(counters, "rate")] : [])];
}

/** 把几条查询的回答按目录顺序合成一份 */
export function mergeSeries(answers: readonly SeriesAnswer[], catalog: readonly MetricDesc[]): readonly Series[] {
  const all = answers.flatMap((a) => a.series);
  const rank = (m: string) => {
    const i = catalog.findIndex((d) => d.name === m);
    return i < 0 ? catalog.length : i;
  };
  return [...all].sort((a, b) => rank(a.metric) - rank(b.metric));
}

/** 一条序列的值在页面上怎么读：cores 写成占一个核的百分比，bool 写成 1/0，counter 是每秒速率 */
export type ValueKind = "percent" | "bytes" | "bytesRate" | "count" | "countRate" | "bool";

export function valueKind(unit: string, counter: boolean): ValueKind {
  if (unit === "cores") return "percent";
  if (unit === "bool") return "bool";
  if (unit === "bytes") return counter ? "bytesRate" : "bytes";
  return counter ? "countRate" : "count";
}
