import { ShieldAlert } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const jitModule: ModuleManifest = {
  id: "jit",
  scope: "governance",
  path: "/governance/jit",
  group: "security",
  icon: ShieldAlert,
  titleKey: "nav.jit",
  descriptionKey: "module.jit.desc",
  requires: "jit.grant.request",
};
