import { Boxes } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const servicesModule: ModuleManifest = {
  id: "services",
  scope: "host",
  path: "/hosts/$hostId/services",
  titleKey: "module.services",
  descriptionKey: "module.services.desc",
  icon: Boxes,
  group: "operate",
  requires: "service.list",
};
