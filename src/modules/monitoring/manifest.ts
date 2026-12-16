import { ScanSearch } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

/** 服务域下的主机级发现与行为检查（/services/discovery）。 */
export const monitoringModule: ModuleManifest = {
  id: "discovery",
  path: "/services/discovery",
  titleKey: "module.discovery",
  descriptionKey: "module.discovery.desc",
  icon: ScanSearch,
  group: "operate",
  requires: "service.discovery.items",
};
