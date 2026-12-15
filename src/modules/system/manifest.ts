import { Info } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const systemModule: ModuleManifest = {
  id: "system",
  path: "/system",
  titleKey: "module.system",
  descriptionKey: "module.system.desc",
  icon: Info,
  group: "system",
  requires: "system.settings.show",
};
