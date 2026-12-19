/** 监控 / 主机发现模块对外唯一出口。 */
export { defaultHome, groupDepth, managedRoots, placementProblem, serviceDir, type ServiceRoot } from "./roots";
export { useServiceRoots } from "./use-service-roots";
export { useMonitorCatalog } from "./use-monitor-catalog";
export { useMeasure, useMetricLabel, useUnitLabel } from "./labels";
export {
  ALERT_OPS,
  SERIES_RANGES,
  alertsProblem,
  collectProblem,
  effectiveCollect,
  mergeSeries,
  ruleText,
  sameAlerts,
  sameCollect,
  seriesQueries,
  toRule,
  wireRule,
  type AlertRule,
  type CollectConfig,
  type MonitorCatalog,
  type SeriesRange,
} from "./series";
