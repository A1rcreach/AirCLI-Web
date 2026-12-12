import type { ModuleManifest, NavGroup } from "./module-manifest";
import { overviewModule } from "./overview/manifest";
import { servicesModule } from "./services/manifest";
import { gatewayModule } from "./gateway/manifest";
import { certificatesModule } from "./certificates/manifest";
import { identityModule } from "./identity/manifest";
import { auditModule } from "./audit/manifest";
import { notificationsModule } from "./notifications/manifest";
import { monitoringModule } from "./monitoring/manifest";
import { filesModule } from "./files/manifest";
import { systemModule } from "./system/manifest";
import { showcaseModule } from "./showcase/manifest";

/** 导航顺序即此数组顺序。新增模块：建目录、写 manifest、加到这里。 */
export const MODULES: readonly ModuleManifest[] = [
  overviewModule,
  servicesModule,
  gatewayModule,
  certificatesModule,
  identityModule,
  auditModule,
  notificationsModule,
  monitoringModule,
  filesModule,
  systemModule,
  showcaseModule,
];

export const NAV_GROUPS: readonly NavGroup[] = ["operate", "edge", "security", "observe", "system", "develop"];

export function modulesInGroup(group: NavGroup): readonly ModuleManifest[] {
  return MODULES.filter((m) => m.group === group);
}

export function findModuleByPath(pathname: string): ModuleManifest | undefined {
  return MODULES.find((m) => pathname === m.path || pathname.startsWith(m.path + "/"));
}
