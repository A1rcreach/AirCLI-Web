import { ScanSearch } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

/** 宿主机资产发现、目录归属、Docker 自动发现与异常扫描（/hosts/$hostId/discovery）。 */
export const discoveryModule: ModuleManifest = {
  id: "discovery",
  scope: "host",
  path: "/hosts/$hostId/discovery",
  titleKey: "module.discovery",
  descriptionKey: "module.discovery.desc",
  icon: ScanSearch,
  requires: "service.discovery.items",
};
