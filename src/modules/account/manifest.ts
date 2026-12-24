import { UserRound } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const accountModule: ModuleManifest = {
  id: "account",
  scope: "account",
  path: "/account/settings",
  titleKey: "module.account",
  descriptionKey: "module.account.desc",
  icon: UserRound,
  requires: null,
};
