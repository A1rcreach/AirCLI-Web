import { Cpu } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const runtimesModule: ModuleManifest = {
  id: "runtimes",
  scope: "host",
  path: "/hosts/$hostId/runtimes/systemd",
  titleKey: "module.runtimes",
  descriptionKey: "module.runtimes.desc",
  icon: Cpu,
  group: "system",
  requires: "runtime.list",
};
