import { SlidersHorizontal } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

/** 平台级系统设置模块（/governance/settings）。 */
export const platformSettingsModule: ModuleManifest = {
  id: "platform-settings",
  scope: "governance",
  path: "/governance/settings",
  titleKey: "module.settings",
  descriptionKey: "module.settings.desc",
  icon: SlidersHorizontal,
  requires: null,
};
