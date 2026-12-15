import { Activity } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const monitoringModule: ModuleManifest = {
  id: "monitoring",
  path: "/monitoring",
  titleKey: "module.monitoring",
  descriptionKey: "module.monitoring.desc",
  icon: Activity,
  group: "observe",
  requires: "monitor.items",
};
