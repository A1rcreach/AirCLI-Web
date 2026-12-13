import { isPathActive } from "../routing";
import type { ModuleManifest, NavGroup } from "./module-manifest";
import { overviewModule } from "./overview/manifest";
import { servicesModule } from "./services/manifest";
import { sitesModule } from "./sites/manifest";
import { runtimesModule } from "./runtimes/manifest";
import { pluginsModule } from "./plugins/manifest";
import { settingsModule } from "./settings/manifest";
import { certificatesModule } from "./certificates/manifest";
import { identityModule } from "./identity/manifest";
import { auditModule } from "./audit/manifest";
import { notificationsModule } from "./notifications/manifest";
import { monitoringModule } from "./monitoring/manifest";
import { systemModule } from "./system/manifest";
import { showcaseModule } from "./showcase/manifest";

/** 导航顺序即此数组顺序。新增模块：建目录、写 manifest、加到这里。 */
export const MODULES: readonly ModuleManifest[] = [
  overviewModule,
  servicesModule,
  sitesModule,
  certificatesModule,
  identityModule,
  auditModule,
  notificationsModule,
  monitoringModule,
  runtimesModule,
  pluginsModule,
  settingsModule,
  systemModule,
  showcaseModule,
];

export const NAV_GROUPS: readonly NavGroup[] = ["operate", "edge", "security", "observe", "system", "develop"];

export function modulesInGroup(group: NavGroup): readonly ModuleManifest[] {
  return MODULES.filter((m) => m.group === group);
}

export function findModuleByPath(pathname: string): ModuleManifest | undefined {
  return MODULES.find((m) => isPathActive(pathname, m.path, false));
}
