import { HardDrive } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const backupsModule: ModuleManifest = {
  id: "backups",
  scope: "governance",
  path: "/governance/backups",
  titleKey: "module.backups",
  descriptionKey: "module.backups.desc",
  icon: HardDrive,
  requires: "backup.status",
};
