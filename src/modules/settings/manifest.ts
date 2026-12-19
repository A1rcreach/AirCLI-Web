import { SlidersHorizontal } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const settingsModule: ModuleManifest = {
  id: "settings",
  scope: "governance",
  path: "/governance/settings",
  titleKey: "module.settings",
  descriptionKey: "module.settings.desc",
  icon: SlidersHorizontal,
  group: "system",
  requires: null,
};
