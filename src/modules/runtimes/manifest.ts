import { Cpu } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const runtimesModule: ModuleManifest = {
  id: "runtimes",
  path: "/runtimes",
  titleKey: "module.runtimes",
  descriptionKey: "module.runtimes.desc",
  icon: Cpu,
  group: "system",
  requires: "runtime.list",
};
