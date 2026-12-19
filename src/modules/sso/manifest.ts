import { KeyRound } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const ssoModule: ModuleManifest = {
  id: "sso",
  scope: "governance",
  path: "/governance/sso/users",
  group: "security",
  icon: KeyRound,
  titleKey: "nav.sso",
  descriptionKey: "module.sso.desc",
  requires: "sso.account.list",
};
