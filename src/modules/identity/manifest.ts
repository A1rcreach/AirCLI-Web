import { Users } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const identityModule: ModuleManifest = {
  id: "identity",
  scope: "governance",
  path: "/governance/identity/accounts",
  titleKey: "module.identity",
  descriptionKey: "module.identity.desc",
  icon: Users,
  group: "security",
  requires: "identity.account.list",
};
