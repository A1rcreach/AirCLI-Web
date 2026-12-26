import type { ControlTransport } from "../../control";
import type { MonitorCatalogResult, MonitorQueryParams } from "../../contract/contract";
import { toRule, type FiringAlert, type MonitorCatalog, type SeriesAnswer, type SeriesQuery } from "./series";

export type { FiringAlert, MonitorCatalog, SeriesAnswer, SeriesQuery };

export interface ServiceAlertsSource {
  /** 采集目录（service.monitor.catalog，管理员）：指标、折叠方式、比较符与采集上下限 */
  catalog(signal?: AbortSignal): Promise<MonitorCatalog>;
  /** 一个服务已采集的时序（service.monitor.query，管理员）：页面与告警评估读同一层 */
  query(name: string, q: SeriesQuery, signal?: AbortSignal): Promise<SeriesAnswer>;
  /** 正在触发的告警（service.monitor.alerts，管理员） */
  alerts(signal?: AbortSignal): Promise<readonly FiringAlert[]>;
}

const sec = (ms: number) => (ms ? Math.floor(ms / 1000) : 0);

const toCatalog = (c: MonitorCatalogResult): MonitorCatalog => ({
  metrics: (c.metrics ?? []).map((m) => ({ name: m.name, unit: m.unit, source: m.source, counter: m.counter })),
  defaultMetrics: c.default_metrics ?? [],
  aggs: c.aggs ?? [],
  ops: c.ops ?? [],
  limits: {
    defaultIntervalSeconds: c.limits.default_interval_seconds,
    minIntervalSeconds: c.limits.min_interval_seconds,
    maxIntervalSeconds: c.limits.max_interval_seconds,
    defaultRetentionDays: c.limits.default_retention_days,
    maxRetentionDays: c.limits.max_retention_days,
    maxAlerts: c.limits.max_alerts,
    maxForSeconds: c.limits.max_for_seconds,
  },
});

export function createControlServiceAlertsSource(transport: ControlTransport): ServiceAlertsSource {
  return {
    async catalog(signal) {
      return toCatalog((await transport.call("service.monitor.catalog", {}, { signal })).result);
    },
    async query(name, q, signal) {
      const params: MonitorQueryParams = {
        name,
        ...(q.metrics.length ? { metrics: [...q.metrics] } : {}),
        last_seconds: q.lastSeconds,
        ...(q.stepSeconds ? { step_seconds: q.stepSeconds } : {}),
        ...(q.agg ? { agg: q.agg } : {}),
      };
      const { result } = await transport.call("service.monitor.query", params, { signal });
      return {
        since: sec(result.since),
        until: sec(result.until),
        series: (result.series ?? []).map((x) => ({
          metric: x.metric,
          unit: x.unit,
          points: (x.points ?? []).map((p) => ({ at: sec(p.at), value: p.measure })),
        })),
      };
    },
    async alerts(signal) {
      const { result } = await transport.call("service.monitor.alerts", {}, { signal });
      return (result.alerts ?? []).map((a) => ({
        service: a.service,
        rule: toRule(a.rule),
        measure: a.measure,
        since: sec(a.since),
      }));
    },
  };
}

declare module "../../ports/sources-context" {
  interface AppSourceRegistry {
    serviceAlerts: ServiceAlertsSource;
  }
}
