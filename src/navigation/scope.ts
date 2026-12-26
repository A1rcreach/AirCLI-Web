import { useCurrentRoute } from "./navigation";
import { LOCAL_HOST_ID } from "../primitive/local-host";
import { tryHostId, type HostId } from "../primitive/nominal";


export type AppScopeKind = "global" | "host" | "governance" | "account";

export type HostSection =
  | "overview"
  | "services"
  | "discovery"
  | "alerts"
  | "sites"
  | "certificates"
  | "systemd"
  | "docker"
  | "users"
  | "groups"
  | "system"
  | "sync"
  | "restore";

export type GovernanceSection =
  | "enroll"
  | "enrollSetup"
  | "enrollTokens"
  | "identityAccounts"
  | "identityRoles"
  | "identityTokens"
  | "identityCredentials"
  | "ssoUsers"
  | "ssoOidc"
  | "ssoTickets"
  | "jit"
  | "audit"
  | "alert-delivery"
  | "backups"
  | "settings";

export type AccountSection = "settings" | "sessions" | "performance";

export interface GlobalScope {
  readonly kind: "global";
}

export interface HostScope {
  readonly kind: "host";
  /** 解码后的目标主机 ID（"local" 表示本机 Hub） */
  readonly hostId: HostId;
  /** 单机静态分组侧栏当前激活分区 */
  readonly section: HostSection;
  /** /hosts/<hostId> 之后的子路径（如 ""、"/services"、"/discovery"、"/alerts"、"/certificates"、"/runtimes/docker"、"/sync"） */
  readonly subpath: string;
}

export interface GovernanceScope {
  readonly kind: "governance";
  readonly section: GovernanceSection;
  /** 仅 section === "settings" 且路径带类别段时存在 */
  readonly category?: string;
}

export interface AccountScope {
  readonly kind: "account";
  readonly section: AccountSection;
  /** 仅 section === "settings" 且路径带类别段时存在 */
  readonly category?: string;
}

export type AppScope = GlobalScope | HostScope | GovernanceScope | AccountScope;

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

const DIRECT_HOST_SECTIONS: ReadonlySet<string> = new Set<HostSection>([
  "services",
  "discovery",
  "alerts",
  "sites",
  "certificates",
  "users",
  "groups",
  "system",
  "sync",
  "restore",
]);
const DIRECT_GOV_SECTIONS: ReadonlySet<string> = new Set<GovernanceSection>([
  "enroll",
  "jit",
  "audit",
  "alert-delivery",
  "backups",
  "settings",
]);

function resolveHostSection(third: string, fourth: string): HostSection {
  if (third === "runtimes") {
    return fourth === "docker" ? "docker" : "systemd";
  }
  return DIRECT_HOST_SECTIONS.has(third) ? (third as HostSection) : "overview";
}

function resolveGovernanceSection(second: string, third: string): GovernanceSection {
  if (second === "identity") {
    if (third === "roles") return "identityRoles";
    if (third === "tokens") return "identityTokens";
    if (third === "credentials") return "identityCredentials";
    return "identityAccounts";
  }
  if (second === "sso") {
    if (third === "oidc") return "ssoOidc";
    if (third === "tickets") return "ssoTickets";
    return "ssoUsers";
  }
  if (second === "enroll") {
    if (third === "setup") return "enrollSetup";
    if (third === "tokens") return "enrollTokens";
    return "enroll";
  }
  return DIRECT_GOV_SECTIONS.has(second) ? (second as GovernanceSection) : "enroll";
}

function resolveAccountScope(second: string, third: string): AccountScope {
  if (second === "sessions") return { kind: "account", section: "sessions" };
  if (second === "performance") return { kind: "account", section: "performance" };
  const category = second === "settings" && third ? safeDecode(third) : undefined;
  return category
    ? { kind: "account", section: "settings", category }
    : { kind: "account", section: "settings" };
}

/** 从当前 URL 路径纯函数派生应用作用域（URL 即作用域，不再依赖隐蔽的全局下拉状态）。 */
export function parseAppScope(pathname: string): AppScope {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "hosts" && parts[1]) {
    const hostId = tryHostId(safeDecode(parts[1])) ?? LOCAL_HOST_ID;
    const third = parts[2] ?? "";
    const fourth = parts[3] ?? "";
    const section = resolveHostSection(third, fourth);
    const subpath = parts.length > 2 ? "/" + parts.slice(2).join("/") : "";
    return { kind: "host", hostId, section, subpath };
  }
  if (parts[0] === "governance") {
    const second = parts[1] ?? "enroll";
    const third = parts[2] ?? "";
    const section = resolveGovernanceSection(second, third);
    const category = section === "settings" && third ? safeDecode(third) : undefined;
    return category ? { kind: "governance", section, category } : { kind: "governance", section };
  }
  if (parts[0] === "account") {
    return resolveAccountScope(parts[1] ?? "settings", parts[2] ?? "");
  }
  return { kind: "global" };
}

/** 构造单机路径 */
export function buildHostPath(hostId: string, subpath = ""): string {
  const encoded = encodeURIComponent(hostId || LOCAL_HOST_ID);
  if (!subpath || subpath === "/") return `/hosts/${encoded}`;
  return `/hosts/${encoded}${subpath.startsWith("/") ? subpath : `/${subpath}`}`;
}

/**
 * 在单机工作区内切换目标主机并保留当前同级功能页
 */
export function switchHostPath(currentPathname: string, nextHostId: string): string {
  const scope = parseAppScope(currentPathname);
  if (scope.kind !== "host") return buildHostPath(nextHostId);
  const parts = scope.subpath.split("/").filter(Boolean);
  if (parts.length === 0) return buildHostPath(nextHostId);
  if (parts[0] === "services") return buildHostPath(nextHostId, "/services");
  if (parts[0] === "discovery") return buildHostPath(nextHostId, "/discovery");
  if (parts[0] === "alerts") return buildHostPath(nextHostId, "/alerts");
  if (parts[0] === "sites") return buildHostPath(nextHostId, "/sites");
  if (parts[0] === "certificates") return buildHostPath(nextHostId, "/certificates");
  if (parts[0] === "runtimes") {
    return buildHostPath(nextHostId, parts[1] === "docker" ? "/runtimes/docker" : "/runtimes/systemd");
  }
  if (parts[0] === "users") return buildHostPath(nextHostId, "/users");
  if (parts[0] === "groups") return buildHostPath(nextHostId, "/groups");
  if (parts[0] === "system") return buildHostPath(nextHostId, "/system");
  if (parts[0] === "sync") return buildHostPath(nextHostId, "/sync");
  if (parts[0] === "restore") return buildHostPath(nextHostId, "/restore");
  return buildHostPath(nextHostId);
}

/** 当前路由派生出的作用域 */
export function useAppScope(): AppScope {
  const { pathname } = useCurrentRoute();
  return parseAppScope(pathname);
}

/** 当前单机工作区的主机 ID；非单机态回退为 "local"（供从全局跳转单机子页时作为默认目标） */
export function useCurrentHostId(): HostId {
  const scope = useAppScope();
  return scope.kind === "host" ? scope.hostId : LOCAL_HOST_ID;
}
