import { BellRing } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

/** 宿主机服务指标采集目录、时序查询与触发中告警（/hosts/$hostId/alerts）。 */
export const serviceAlertsModule: ModuleManifest = {
  id: "service-alerts",
  scope: "host",
  path: "/hosts/$hostId/alerts",
  titleKey: "nav.host.alerts",
  descriptionKey: "monitor.alerts.desc",
  icon: BellRing,
  requires: "service.monitor.alerts",
};
