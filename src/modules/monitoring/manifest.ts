import { ScanSearch } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

/** 宿主机级发现与行为监控（/hosts/$hostId/discovery）。 */
export const monitoringModule: ModuleManifest = {
  id: "discovery",
  scope: "host",
  path: "/hosts/$hostId/discovery",
  titleKey: "module.discovery",
  descriptionKey: "module.discovery.desc",
  icon: ScanSearch,
  group: "operate",
  requires: "service.discovery.items",
};
