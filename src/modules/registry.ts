import type { LucideIcon } from "lucide-react";
import {
  Activity,
  AppWindow,
  ArchiveRestore,
  ArrowLeftRight,
  Award,
  Bell,
  BellRing,
  Container,
  Cpu,
  Globe,
  Info,
  KeyRound,
  Network,
  ScanSearch,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  TerminalSquare,
  Ticket,
  UserCheck,
  Users,
  UsersRound,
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
import { hostUsersModule } from "./host-users/manifest";
import { hostGroupsModule } from "./host-groups/manifest";
import { hostSSHModule } from "./host-ssh/manifest";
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
  hostUsersModule,
  hostGroupsModule,
  hostSSHModule,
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

export interface HostNavSection {
  readonly id: string;
  readonly titleKey?: MessageKey;
  readonly items: readonly HostNavEntry[];
}

/** 单机工作区单层静态分组侧栏（不可折叠，分组小标题不可点击，严禁手风琴）。 */
export const HOST_NAV_SECTIONS: readonly HostNavSection[] = [
  {
    id: "overview",
    items: [
      { id: "overview", path: "/hosts/$hostId", titleKey: "nav.host.overview", icon: Activity, requires: null },
    ],
  },
  {
    id: "services",
    titleKey: "nav.host.group.services",
    items: [
      { id: "services", path: "/hosts/$hostId/services", titleKey: "nav.host.servicesList", icon: TerminalSquare, requires: "service.list" },
      { id: "discovery", path: "/hosts/$hostId/discovery", titleKey: "nav.host.discovery", icon: ScanSearch, requires: "service.discovery.items" },
      { id: "alerts", path: "/hosts/$hostId/alerts", titleKey: "nav.host.alerts", icon: BellRing, requires: "service.monitor.alerts" },
    ],
  },
  {
    id: "gateway",
    titleKey: "nav.host.group.gateway",
    items: [
      { id: "sites", path: "/hosts/$hostId/sites", titleKey: "nav.host.sitesRoutes", icon: Globe, requires: "gateway.status" },
      { id: "certificates", path: "/hosts/$hostId/certificates", titleKey: "nav.host.certificates", icon: ShieldCheck, requires: "cert.list" },
    ],
  },
  {
    id: "runtimes",
    titleKey: "nav.host.group.runtimes",
    items: [
      { id: "systemd", path: "/hosts/$hostId/runtimes/systemd", titleKey: "nav.host.systemd", icon: Cpu, requires: "runtime.list" },
      { id: "docker", path: "/hosts/$hostId/runtimes/docker", titleKey: "nav.host.docker", icon: Container, requires: "runtime.list" },
    ],
  },
  {
    id: "accounts",
    titleKey: "nav.host.group.accounts",
    items: [
      { id: "users", path: "/hosts/$hostId/users", titleKey: "nav.host.users", icon: Users, requires: "host_user.list" },
      { id: "groups", path: "/hosts/$hostId/groups", titleKey: "nav.host.groups", icon: UsersRound, requires: "group.list" },
      { id: "ssh", path: "/hosts/$hostId/ssh", titleKey: "nav.host.ssh", icon: KeyRound, requires: "sshkey.list" },
    ],
  },
  {
    id: "system",
    titleKey: "nav.host.group.system",
    items: [
      { id: "system", path: "/hosts/$hostId/system", titleKey: "nav.host.systemInfo", icon: Info, requires: "system.config.show" },
      { id: "sync", path: "/hosts/$hostId/sync", titleKey: "nav.host.sync", icon: ArrowLeftRight, requires: "node.sync.list" },
      { id: "restore", path: "/hosts/$hostId/restore", titleKey: "nav.host.restore", icon: ArchiveRestore, requires: "node.restore.list" },
    ],
  },
];

export interface GovernanceNavEntry {
  readonly id: GovernanceSection;
  readonly path: RoutePath;
  readonly titleKey: MessageKey;
  readonly icon: LucideIcon;
  readonly requires: OpName | null;
}

export interface GovernanceNavSection {
  readonly id: string;
  readonly titleKey?: MessageKey;
  readonly items: readonly GovernanceNavEntry[];
}

/** 平台治理态单层静态分组侧栏（不可折叠，分组小标题不可点击，严禁手风琴）。 */
export const GOVERNANCE_NAV_SECTIONS: readonly GovernanceNavSection[] = [
  {
    id: "enroll",
    items: [
      { id: "enroll", path: "/governance/enroll", titleKey: "nav.gov.enroll", icon: Network, requires: "node.list" },
    ],
  },
  {
    id: "identity",
    titleKey: "nav.gov.group.identity",
    items: [
      { id: "identityAccounts", path: "/governance/identity/accounts", titleKey: "nav.gov.identityAccounts", icon: Users, requires: "identity.account.list" },
      { id: "identityTokens", path: "/governance/identity/tokens", titleKey: "nav.gov.identityTokens", icon: KeyRound, requires: "identity.token.list" },
      { id: "identityCredentials", path: "/governance/identity/credentials", titleKey: "nav.gov.identityCredentials", icon: Award, requires: "cert.remote_cli.list" },
    ],
  },
  {
    id: "sso",
    titleKey: "nav.gov.group.sso",
    items: [
      { id: "ssoUsers", path: "/governance/sso/users", titleKey: "nav.gov.ssoUsers", icon: UserCheck, requires: "sso.account.list" },
      { id: "ssoOidc", path: "/governance/sso/oidc", titleKey: "nav.gov.ssoOidc", icon: AppWindow, requires: "sso.oidc.client.list" },
      { id: "ssoTickets", path: "/governance/sso/tickets", titleKey: "nav.gov.ssoTickets", icon: Ticket, requires: "sso.account.list" },
    ],
  },
  {
    id: "platform",
    titleKey: "nav.gov.group.platform",
    items: [
      { id: "jit", path: "/governance/jit", titleKey: "nav.gov.jit", icon: ShieldAlert, requires: "jit.grant.request" },
      { id: "audit", path: "/governance/audit", titleKey: "nav.gov.audit", icon: ScrollText, requires: "audit.authz.list" },
      { id: "notifications", path: "/governance/notifications", titleKey: "nav.gov.notifications", icon: Bell, requires: "notify.list" },
      { id: "settings", path: "/governance/settings", titleKey: "nav.gov.settings", icon: SlidersHorizontal, requires: null },
    ],
  },
];

export function modulesInGroup(group: NavGroup): readonly ModuleManifest[] {
  return MODULES.filter((m) => m.group === group);
}

/** 按当前 pathname 匹配所属模块（支持单机参数路径 /hosts/:hostId/... 与治理路径 /governance/...）。 */
export function findModuleByPath(pathname: string): ModuleManifest | undefined {
  const scope = parseAppScope(pathname);
  if (scope.kind === "host") {
    const sub = scope.subpath;
    if (sub === "/discovery" || sub.startsWith("/discovery/") || sub === "/alerts" || sub.startsWith("/alerts/")) return monitoringModule;
    if (sub === "/services" || sub.startsWith("/services/")) return servicesModule;
    if (sub === "/certificates" || sub.startsWith("/certificates/")) return certificatesModule;
    if (sub === "/sites" || sub.startsWith("/sites/")) return sitesModule;
    if (sub === "/runtimes" || sub.startsWith("/runtimes/")) return runtimesModule;
    if (sub === "/sync" || sub.startsWith("/sync/") || sub === "/restore" || sub.startsWith("/restore/")) return nodesModule;
    if (sub === "/users" || sub.startsWith("/users/")) return hostUsersModule;
    if (sub === "/groups" || sub.startsWith("/groups/")) return hostGroupsModule;
    if (sub === "/ssh" || sub.startsWith("/ssh/")) return hostSSHModule;
    if (sub === "/system" || sub.startsWith("/system/")) return systemModule;
    return nodesModule;
  }
  if (scope.kind === "governance") {
    if (scope.section === "notifications") return notificationsModule;
    if (scope.section === "identityAccounts" || scope.section === "identityTokens" || scope.section === "identityCredentials") return identityModule;
    if (scope.section === "ssoUsers" || scope.section === "ssoOidc" || scope.section === "ssoTickets") return ssoModule;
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
