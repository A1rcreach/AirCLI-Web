import { KeyRound } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const jitModule: ModuleManifest = {
  id: "jit",
  path: "/jit",
  group: "security",
  icon: KeyRound,
  titleKey: "nav.jit",
  descriptionKey: "module.jit.desc",
  requires: "jit.grant.request",
};
