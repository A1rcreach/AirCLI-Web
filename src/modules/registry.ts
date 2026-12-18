import { isPathActive } from "../routing";
import type { ModuleManifest, NavGroup } from "./module-manifest";
import { overviewModule } from "./overview/manifest";
import { servicesModule } from "./services/manifest";
import { nodesModule } from "./nodes/manifest";
import { sitesModule } from "./sites/manifest";
import { runtimesModule } from "./runtimes/manifest";
import { settingsModule } from "./settings/manifest";
import { interfaceSettingHints } from "./settings/settings";
import { monitoringSettingHints } from "./monitoring/settings";
import { auditSettingHints } from "./audit/settings";
import { certSettingHints } from "./certificates/settings";
import { identitySettingHints } from "./identity/settings";
import { siteSettingHints } from "./sites/settings";
import { serviceSettingHints } from "./services/settings";
import type { SettingHint } from "../settings";
import { certificatesModule } from "./certificates/manifest";
import { identityModule } from "./identity/manifest";
import { ssoModule } from "./sso/manifest";
import { jitModule } from "./jit/manifest";
import { auditModule } from "./audit/manifest";
import { notificationsModule } from "./notifications/manifest";
import { monitoringModule } from "./monitoring/manifest";
import { systemModule } from "./system/manifest";
import { showcaseModule } from "./showcase/manifest";

/** 导航顺序即此数组顺序。新增模块：建目录、写 manifest、加到这里。 */
export const MODULES: readonly ModuleManifest[] = [
  overviewModule,
  servicesModule,
  nodesModule,
  sitesModule,
  certificatesModule,
  identityModule,
  ssoModule,
  jitModule,
  auditModule,
  notificationsModule,
  monitoringModule,
  runtimesModule,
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
  // 最长路径优先：/services/discovery 归发现，而不是被 /services 前缀抢走
  let best: ModuleManifest | undefined;
  for (const m of MODULES) {
    if (!isPathActive(pathname, m.path, false)) continue;
    if (!best || m.path.length > best.path.length) best = m;
  }
  return best;
}

/** 各模块的配置展示提示，由应用装配点交给配置注册表；面板本身不 import 任何模块。 */
/** 两键跳转的目标是导航里的模块；冲突检查由编辑器对快捷键分发器里登记的全部绑定进行。 */
const goToHint: SettingHint = { key: "ui.shortcuts_go_to", control: "key-sequences", sequences: { targets: MODULES.map((m) => ({ id: m.id, titleKey: m.titleKey })) } };

export const SETTING_HINTS: readonly (readonly SettingHint[])[] = [interfaceSettingHints, auditSettingHints, certSettingHints, identitySettingHints, siteSettingHints, serviceSettingHints, monitoringSettingHints, [goToHint]];
