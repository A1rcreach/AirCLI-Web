import { Palette } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const showcaseModule: ModuleManifest = {
  id: "showcase",
  scope: "global",
  path: "/showcase",
  titleKey: "module.showcase",
  descriptionKey: "module.showcase.desc",
  icon: Palette,
  group: "develop",
  requires: null,
  sections: [],
};
