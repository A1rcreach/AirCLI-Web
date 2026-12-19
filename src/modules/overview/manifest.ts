import { Home } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const overviewModule: ModuleManifest = {
  id: "overview",
  scope: "global",
  path: "/overview",
  titleKey: "module.overview",
  descriptionKey: "module.overview.desc",
  icon: Home,
  group: "operate",
  requires: "system.health",
};
