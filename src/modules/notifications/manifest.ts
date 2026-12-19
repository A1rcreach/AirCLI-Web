import { Bell } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const notificationsModule: ModuleManifest = {
  id: "notifications",
  scope: "global",
  path: "/notifications",
  titleKey: "module.notifications",
  descriptionKey: "module.notifications.desc",
  icon: Bell,
  group: "observe",
  requires: "notify.list",
};
