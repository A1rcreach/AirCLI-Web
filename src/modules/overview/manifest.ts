import { LayoutDashboard } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const overviewModule: ModuleManifest = {
  id: "overview",
  path: "/overview",
  titleKey: "module.overview",
  descriptionKey: "module.overview.desc",
  icon: LayoutDashboard,
  group: "operate",
  requires: "system.health",
};
