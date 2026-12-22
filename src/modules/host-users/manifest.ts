import { Users } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const hostUsersModule: ModuleManifest = {
  id: "host-users",
  scope: "host",
  path: "/hosts/$hostId/users",
  titleKey: "module.hostUsers",
  descriptionKey: "module.hostUsers.desc",
  icon: Users,
  group: "system",
  requires: "host_user.list",
};
