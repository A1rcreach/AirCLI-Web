import type { ModuleManifest } from "./module-manifest";
import type { SettingHint } from "../settings";
import { overviewModule } from "./overview/manifest";
import { dashboardModule } from "./dashboard/manifest";
import { fleetModule } from "./fleet/manifest";
import { syncRestoreModule } from "./sync-restore/manifest";
import { hostTelemetryModule } from "./host-telemetry/manifest";
import { runtimesModule } from "./runtimes/manifest";
import { servicesModule } from "./services/manifest";
import { discoveryModule } from "./discovery/manifest";
import { serviceAlertsModule } from "./service-alerts/manifest";
import { sitesModule } from "./sites/manifest";
import { certificatesModule } from "./certificates/manifest";
import { identityModule } from "./identity/manifest";
import { ssoModule } from "./sso/manifest";
import { jitModule } from "./jit/manifest";
import { auditModule } from "./audit/manifest";
import { alertDeliveryModule } from "./alert-delivery/manifest";
import { backupsModule } from "./backups/manifest";
import { notificationsModule } from "./notifications/manifest";
import { platformSettingsModule } from "./platform-settings/manifest";
import { accountModule } from "./account/manifest";
import { hostUsersModule } from "./host-users/manifest";
import { hostGroupsModule } from "./host-groups/manifest";
import { systemModule } from "./system/manifest";
import { showcaseModule } from "./showcase/manifest";
import { interfaceSettingHints } from "./platform-settings/settings";
import { discoverySettingHints } from "./discovery/settings";
import { auditSettingHints } from "./audit/settings";
import { certSettingHints } from "./certificates/settings";
import { identitySettingHints } from "./identity/settings";
import { siteSettingHints } from "./sites/settings";
import { serviceSettingHints } from "./services/settings";

/** 全部业务模块（单一模块元数据清单，供导航树、权限门卫与命令面板按 ID 引用）。 */
export const MODULES: readonly ModuleManifest[] = [
  overviewModule,
  dashboardModule,
  hostTelemetryModule,
  fleetModule,
  syncRestoreModule,
  runtimesModule,
  servicesModule,
  discoveryModule,
  serviceAlertsModule,
  sitesModule,
  certificatesModule,
  identityModule,
  ssoModule,
  jitModule,
  auditModule,
  alertDeliveryModule,
  backupsModule,
  notificationsModule,
  platformSettingsModule,
  accountModule,
  hostUsersModule,
  hostGroupsModule,
  systemModule,
  ...(import.meta.env.DEV ? [showcaseModule] : []),
];

const MODULE_BY_ID: ReadonlyMap<string, ModuleManifest> = new Map(MODULES.map((m) => [m.id, m]));

export function getModuleById(id: string): ModuleManifest | undefined {
  return MODULE_BY_ID.get(id);
}

const goToHint: SettingHint = {
  key: "ui.shortcuts_go_to",
  control: "key-sequences",
  sequences: { targets: MODULES.map((m) => ({ id: m.id, titleKey: m.titleKey })) },
};

export const SETTING_HINTS: readonly (readonly SettingHint[])[] = [
  interfaceSettingHints,
  auditSettingHints,
  certSettingHints,
  identitySettingHints,
  siteSettingHints,
  serviceSettingHints,
  discoverySettingHints,
  [goToHint],
];
