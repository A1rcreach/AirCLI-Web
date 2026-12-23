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
  // 单用户详情页由页面内细粒度校验 host_user.show / sshkey.list，避免仅有 sshkey 权限的角色被主门禁误拦
  resolveGate: (segments) => (segments[0] ? { requires: null } : null),
};
