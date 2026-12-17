import { useAvailability } from "../../access";
import { dataOf, useResource, type LiveResource } from "../../primitive/async";
import { useMonitorSource } from "./monitor-source-context";
import type { MonitorCatalog } from "./series";

/**
 * 采集目录（service.monitor.catalog，管理员）：采集配置与告警规则的编辑、时序页都按它给出的指标与上下限。
 * 读不到（不是管理员）时为 null：页面只显示已有配置，不提供按目录的编辑。
 */
export function useMonitorCatalog(): { catalog: MonitorCatalog | null; allowed: boolean; resource: LiveResource<MonitorCatalog | null> } {
  const a = useAvailability("service.monitor.catalog");
  const source = useMonitorSource();
  const allowed = a.state === "available";
  const resource = useResource((signal) => (allowed ? source.catalog(signal) : Promise.resolve(null)), [source, allowed]);
  return { catalog: dataOf(resource) ?? null, allowed, resource };
}
