import { ScrollText } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const auditModule: ModuleManifest = {
  id: "audit",
  scope: "governance",
  path: "/governance/audit",
  titleKey: "module.audit",
  descriptionKey: "module.audit.desc",
  icon: ScrollText,
  group: "security",
  requires: "audit.authz.list",
};
