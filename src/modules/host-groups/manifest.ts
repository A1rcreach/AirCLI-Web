import { UsersRound } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const hostGroupsModule: ModuleManifest = {
  id: "host-groups",
  scope: "host",
  path: "/hosts/$hostId/groups",
  titleKey: "module.hostGroups",
  descriptionKey: "module.hostGroups.desc",
  icon: UsersRound,
  group: "system",
  requires: "group.list",
};
