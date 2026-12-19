import { ScanSearch } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

/** 宿主机级发现与行为监控（/hosts/$hostId/services/discovery）。 */
export const monitoringModule: ModuleManifest = {
  id: "discovery",
  scope: "host",
  path: "/hosts/$hostId/services/discovery",
  titleKey: "module.discovery",
  descriptionKey: "module.discovery.desc",
  icon: ScanSearch,
  group: "operate",
  requires: "service.discovery.items",
};
