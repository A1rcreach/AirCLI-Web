import type { FiringAlert, MonitorCatalog, Series, SeriesAnswer, SeriesQuery } from "./series";
import type { ServiceAlertsSource } from "./source";

export const monitorCatalog = (patch: Partial<MonitorCatalog> = {}): MonitorCatalog => ({
  metrics: [
    { name: "cpu", unit: "cores", source: "sample", counter: false },
    { name: "memory", unit: "bytes", source: "sample", counter: false },
    { name: "pids", unit: "count", source: "sample", counter: false },
    { name: "io_read", unit: "bytes", source: "sample", counter: true },
    { name: "io_write", unit: "bytes", source: "sample", counter: true },
    { name: "net_rx", unit: "bytes", source: "sample", counter: true },
    { name: "net_tx", unit: "bytes", source: "sample", counter: true },
    { name: "restarts", unit: "count", source: "vitals", counter: true },
    { name: "up", unit: "bool", source: "vitals", counter: false },
    { name: "running", unit: "count", source: "vitals", counter: false },
  ],
  defaultMetrics: ["cpu", "memory", "restarts", "up"],
  aggs: ["avg", "max", "min", "last", "rate"],
  ops: [">", "<"],
  limits: { defaultIntervalSeconds: 60, minIntervalSeconds: 10, maxIntervalSeconds: 3600, defaultRetentionDays: 7, maxRetentionDays: 90, maxAlerts: 16, maxForSeconds: 86400 },
  ...patch,
});

export const firingAlert = (patch: Partial<FiringAlert> = {}): FiringAlert => ({
  service: "web",
  rule: { metric: "cpu", op: "gt", threshold: 0.8, forSeconds: 300 },
  measure: 0.92,
  since: 1_700_000_000,
  ...patch,
});

export interface TestServiceAlertsSource extends ServiceAlertsSource {
  readonly calls: string[];
  readonly queries: ({ name: string } & SeriesQuery)[];
}

export function createTestServiceAlertsSource(
  init: {
    catalog?: MonitorCatalog;
    alerts?: readonly FiringAlert[];
    series?: readonly Series[] | ((name: string, q: SeriesQuery) => SeriesAnswer);
  } = {},
): TestServiceAlertsSource {
  const calls: string[] = [];
  const queries: ({ name: string } & SeriesQuery)[] = [];
  const cat = init.catalog ?? monitorCatalog();
  const alerts = init.alerts ?? [];
  return {
    calls,
    queries,
    catalog: async () => {
      calls.push("catalog");
      return cat;
    },
    alerts: async () => {
      calls.push("alerts");
      return alerts;
    },
    query: async (name, q) => {
      calls.push(`query ${name}`);
      queries.push({ name, ...q });
      if (typeof init.series === "function") return init.series(name, q);
      const until = 1_700_003_600;
      const since = until - q.lastSeconds;
      if (Array.isArray(init.series)) {
        const want = new Set(q.metrics);
        const filtered = want.size ? init.series.filter((s) => want.has(s.metric)) : [...init.series];
        return { since, until, series: filtered };
      }
      const metrics = q.metrics.length ? q.metrics : cat.defaultMetrics;
      return {
        since,
        until,
        series: metrics.map((metric) => ({
          metric,
          unit: cat.metrics.find((m) => m.name === metric)?.unit ?? "count",
          points: [
            { at: since, value: 0.25 },
            { at: until, value: 0.42 },
          ],
        })),
      };
    },
  };
}
