import { useCurrentRoute } from "./navigation";

/** 默认本机（Hub）在 URL 中的规范占位标识 */
export const LOCAL_HOST_ID = "local" as const;

export type AppScopeKind = "global" | "host" | "governance";

export type HostSection = "overview" | "services" | "sites" | "runtimes" | "system";

export type GovernanceSection =
  | "enroll"
  | "identity"
  | "sso"
  | "jit"
  | "audit"
  | "settings"
  | "notifications";

export interface GlobalScope {
  readonly kind: "global";
}

export interface HostScope {
  readonly kind: "host";
  /** 解码后的目标主机 ID（"local" 表示本机 Hub） */
  readonly hostId: string;
  /** 单机 5 项一级平铺分区 */
  readonly section: HostSection;
  /** /hosts/<hostId> 之后的子路径（如 ""、"/services"、"/sites/certificates"） */
  readonly subpath: string;
}

export interface GovernanceScope {
  readonly kind: "governance";
  readonly section: GovernanceSection;
}

export type AppScope = GlobalScope | HostScope | GovernanceScope;

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

const HOST_SECTIONS: ReadonlySet<string> = new Set<HostSection>(["services", "sites", "runtimes", "system"]);
const GOV_SECTIONS: ReadonlySet<string> = new Set<GovernanceSection>([
  "enroll",
  "identity",
  "sso",
  "jit",
  "audit",
  "settings",
  "notifications",
]);

/** 从当前 URL 路径纯函数派生应用作用域（URL 即作用域，不再依赖隐蔽的全局下拉状态）。 */
export function parseAppScope(pathname: string): AppScope {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "hosts" && parts[1]) {
    const hostId = safeDecode(parts[1]);
    const third = parts[2] ?? "";
    const section: HostSection = HOST_SECTIONS.has(third) ? (third as HostSection) : "overview";
    const subpath = parts.length > 2 ? "/" + parts.slice(2).join("/") : "";
    return { kind: "host", hostId, section, subpath };
  }
  if (parts[0] === "governance") {
    const second = parts[1] ?? "enroll";
    const section: GovernanceSection = GOV_SECTIONS.has(second) ? (second as GovernanceSection) : "enroll";
    return { kind: "governance", section };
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
 * 在单机工作区内切换目标主机并保留当前同级功能页：
 * - /hosts/a -> /hosts/b
 * - /hosts/a/services 或 /hosts/a/services/nginx/logs -> /hosts/b/services
 * - /hosts/a/services/discovery -> /hosts/b/services/discovery
 * - /hosts/a/sites/certificates/... -> /hosts/b/sites/certificates
 * - /hosts/a/sites/... -> /hosts/b/sites
 * - /hosts/a/runtimes/... -> /hosts/b/runtimes
 * - /hosts/a/system/sync/... -> /hosts/b/system/sync
 * - /hosts/a/system/restore/... -> /hosts/b/system/restore
 * - /hosts/a/system -> /hosts/b/system
 */
export function switchHostPath(currentPathname: string, nextHostId: string): string {
  const scope = parseAppScope(currentPathname);
  if (scope.kind !== "host") return buildHostPath(nextHostId);
  const parts = scope.subpath.split("/").filter(Boolean);
  if (parts.length === 0) return buildHostPath(nextHostId);
  if (parts[0] === "services") {
    if (parts[1] === "discovery") return buildHostPath(nextHostId, "/services/discovery");
    return buildHostPath(nextHostId, "/services");
  }
  if (parts[0] === "sites") {
    if (parts[1] === "certificates") return buildHostPath(nextHostId, "/sites/certificates");
    return buildHostPath(nextHostId, "/sites");
  }
  if (parts[0] === "runtimes") {
    return buildHostPath(nextHostId, "/runtimes");
  }
  if (parts[0] === "system") {
    if (parts[1] === "sync") return buildHostPath(nextHostId, "/system/sync");
    if (parts[1] === "restore") return buildHostPath(nextHostId, "/system/restore");
    return buildHostPath(nextHostId, "/system");
  }
  return buildHostPath(nextHostId);
}

/** 当前路由派生出的作用域 */
export function useAppScope(): AppScope {
  const { pathname } = useCurrentRoute();
  return parseAppScope(pathname);
}

/** 当前单机工作区的主机 ID；非单机态回退为 "local"（供从全局跳转单机子页时作为默认目标） */
export function useCurrentHostId(): string {
  const scope = useAppScope();
  return scope.kind === "host" ? scope.hostId : LOCAL_HOST_ID;
}
