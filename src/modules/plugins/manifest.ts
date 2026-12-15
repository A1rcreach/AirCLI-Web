import { Puzzle } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const pluginsModule: ModuleManifest = {
  id: "plugins",
  path: "/plugins",
  titleKey: "module.plugins",
  descriptionKey: "module.plugins.desc",
  icon: Puzzle,
  group: "system",
  requires: "plugin.list",
};
