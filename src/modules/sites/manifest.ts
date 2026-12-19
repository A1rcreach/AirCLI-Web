import { Waypoints } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const sitesModule: ModuleManifest = {
  id: "sites",
  scope: "host",
  path: "/hosts/$hostId/sites",
  titleKey: "module.sites",
  descriptionKey: "module.sites.desc",
  icon: Waypoints,
  group: "edge",
  requires: "gateway.status",
};
