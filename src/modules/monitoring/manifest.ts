import { ScanSearch } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

/** 独立主机级发现与行为监控（/discovery）。 */
export const monitoringModule: ModuleManifest = {
  id: "discovery",
  path: "/discovery",
  titleKey: "module.discovery",
  descriptionKey: "module.discovery.desc",
  icon: ScanSearch,
  group: "operate",
  requires: "service.discovery.items",
};
