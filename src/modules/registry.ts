import { isPathActive } from "../routing";
import type { ModuleManifest, NavGroup } from "./module-manifest";
import { overviewModule } from "./overview/manifest";
import { servicesModule } from "./services/manifest";
import { sitesModule } from "./sites/manifest";
import { runtimesModule } from "./runtimes/manifest";
import { pluginsModule } from "./plugins/manifest";
import { settingsModule } from "./settings/manifest";
import { interfaceSettingHints } from "./settings/settings";
import { pluginSettingHints } from "./plugins/settings";
import type { SettingHint } from "../settings";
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
  // 设计样张只在开发模式出现；生产构建里这一支与样张清单一起被摇掉
  ...(import.meta.env.DEV ? [showcaseModule] : []),
];

export const NAV_GROUPS: readonly NavGroup[] = ["operate", "edge", "security", "observe", "system", "develop"];

export function modulesInGroup(group: NavGroup): readonly ModuleManifest[] {
  return MODULES.filter((m) => m.group === group);
}

export function findModuleByPath(pathname: string): ModuleManifest | undefined {
  return MODULES.find((m) => isPathActive(pathname, m.path, false));
}

/** 各模块的配置展示提示，由应用装配点交给配置注册表；面板本身不 import 任何模块。 */
/** 两键跳转的目标是导航里的模块；应用里没有占用无修饰单键（外框快捷键都带 Ctrl/⌘），reserved 为空。 */
const goToHint: SettingHint = { key: "ui.shortcuts_go_to", control: "key-sequences", sequences: { targets: MODULES.map((m) => ({ id: m.id, titleKey: m.titleKey })), reserved: [] } };

export const SETTING_HINTS: readonly (readonly SettingHint[])[] = [interfaceSettingHints, pluginSettingHints, [goToHint]];
