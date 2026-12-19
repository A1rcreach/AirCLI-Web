import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Bell,
  Cpu,
  Globe,
  KeyRound,
  Network,
  ScrollText,
  ShieldAlert,
  SlidersHorizontal,
  TerminalSquare,
  Users,
  Wrench,
} from "lucide-react";
import type { MessageKey } from "../i18n/locale";
import type { OpName } from "../access";
import { isPathActive, parseAppScope, type GovernanceSection, type HostSection, type RoutePath } from "../routing";
import type { ModuleManifest, NavGroup } from "./module-manifest";
import { overviewModule } from "./overview/manifest";
import { dashboardModule } from "./dashboard/manifest";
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

/** 全部业务模块（路由直达、权限门卫与命令面板元数据来源）。 */
export const MODULES: readonly ModuleManifest[] = [
  overviewModule,
  dashboardModule,
  nodesModule,
  runtimesModule,
  servicesModule,
  monitoringModule,
  sitesModule,
  certificatesModule,
  identityModule,
  ssoModule,
  jitModule,
  auditModule,
  notificationsModule,
  settingsModule,
  systemModule,
  ...(import.meta.env.DEV ? [showcaseModule] : []),
];

export const NAV_GROUPS: readonly NavGroup[] = ["operate", "edge", "security", "observe", "system", "develop"];

export interface GlobalNavEntry {
  readonly id: "overview" | "dashboard" | "governance";
  readonly path: RoutePath;
  readonly titleKey: MessageKey;
  readonly requires: OpName | null;
}

/** 全局态极简顶栏的 3 个主导航入口（零侧栏）。 */
export const GLOBAL_NAV: readonly GlobalNavEntry[] = [
  { id: "overview", path: "/overview", titleKey: "nav.global.overview", requires: "system.health" },
  { id: "dashboard", path: "/dashboard", titleKey: "nav.global.dashboard", requires: "system.health" },
  { id: "governance", path: "/governance/enroll", titleKey: "nav.global.governance", requires: null },
];

export interface HostNavEntry {
  readonly id: HostSection;
  readonly path: RoutePath;
  readonly titleKey: MessageKey;
  readonly icon: LucideIcon;
  readonly requires: OpName | null;
}

/** 单机工作区极简 5 项纯平铺一级侧栏（严禁二级折叠手风琴）。 */
export const HOST_NAV: readonly HostNavEntry[] = [
  { id: "overview", path: "/hosts/$hostId", titleKey: "nav.host.overview", icon: Activity, requires: null },
  { id: "services", path: "/hosts/$hostId/services", titleKey: "nav.host.services", icon: TerminalSquare, requires: "service.list" },
  { id: "sites", path: "/hosts/$hostId/sites", titleKey: "nav.host.sites", icon: Globe, requires: "gateway.status" },
  { id: "runtimes", path: "/hosts/$hostId/runtimes", titleKey: "nav.host.runtimes", icon: Cpu, requires: "runtime.list" },
  { id: "system", path: "/hosts/$hostId/system", titleKey: "nav.host.system", icon: Wrench, requires: "system.config.show" },
];

export interface GovernanceNavEntry {
  readonly id: GovernanceSection;
  readonly path: RoutePath;
  readonly titleKey: MessageKey;
  readonly icon: LucideIcon;
  readonly requires: OpName | null;
}

/** 平台治理态独立 7 项轻量平铺目录。 */
export const GOVERNANCE_NAV: readonly GovernanceNavEntry[] = [
  { id: "enroll", path: "/governance/enroll", titleKey: "nav.gov.enroll", icon: Network, requires: "node.list" },
  { id: "identity", path: "/governance/identity", titleKey: "nav.gov.identity", icon: Users, requires: "identity.account.list" },
  { id: "sso", path: "/governance/sso", titleKey: "nav.gov.sso", icon: KeyRound, requires: "sso.account.list" },
  { id: "jit", path: "/governance/jit", titleKey: "nav.gov.jit", icon: ShieldAlert, requires: "jit.grant.request" },
  { id: "audit", path: "/governance/audit", titleKey: "nav.gov.audit", icon: ScrollText, requires: "audit.authz.list" },
  { id: "settings", path: "/governance/settings", titleKey: "nav.gov.settings", icon: SlidersHorizontal, requires: null },
  { id: "notifications", path: "/governance/notifications", titleKey: "nav.gov.notifications", icon: Bell, requires: "notify.list" },
];

export function modulesInGroup(group: NavGroup): readonly ModuleManifest[] {
  return MODULES.filter((m) => m.group === group);
}

/** 按当前 pathname 匹配所属模块（支持单机参数路径 /hosts/:hostId/... 与治理路径 /governance/...）。 */
export function findModuleByPath(pathname: string): ModuleManifest | undefined {
  const scope = parseAppScope(pathname);
  if (scope.kind === "host") {
    const sub = scope.subpath;
    if (sub === "/services/discovery" || sub.startsWith("/services/discovery/")) return monitoringModule;
    if (sub === "/services" || sub.startsWith("/services/")) return servicesModule;
    if (sub === "/sites/certificates" || sub.startsWith("/sites/certificates/")) return certificatesModule;
    if (sub === "/sites" || sub.startsWith("/sites/")) return sitesModule;
    if (sub === "/runtimes" || sub.startsWith("/runtimes/")) return runtimesModule;
    if (sub === "/system/sync" || sub.startsWith("/system/sync/") || sub === "/system/restore" || sub.startsWith("/system/restore/")) return nodesModule;
    if (sub === "/system" || sub.startsWith("/system/")) return systemModule;
    return nodesModule;
  }
  if (scope.kind === "governance" && scope.section === "notifications") {
    return notificationsModule;
  }
  let best: ModuleManifest | undefined;
  for (const m of MODULES) {
    if (m.path.includes("$")) continue;
    if (!isPathActive(pathname, m.path, false)) continue;
    if (!best || m.path.length > best.path.length) best = m;
  }
  return best;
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
  monitoringSettingHints,
  [goToHint],
];
