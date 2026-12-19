import { Gauge } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const dashboardModule: ModuleManifest = {
  id: "dashboard",
  scope: "global",
  path: "/dashboard",
  titleKey: "module.dashboard",
  descriptionKey: "module.dashboard.desc",
  icon: Gauge,
  group: "operate",
  requires: "system.health",
};
