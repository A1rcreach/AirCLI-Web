import type { QueryKey } from "@tanstack/react-query";
import { LOCAL_HOST_ID } from "../primitive/local-host";

/**
 * 全站唯一的 TanStack Query Key 工厂与匹配器（单一真相源）。
 *
 * 层级约定：
 * - host(nodeId, 域, ...)：宿主机域数据，严格绑定目标节点（null = 本机 local），切节点自动隔离缓存；
 * - hub(域, ...)：控制面全局数据，始终来自 Hub 视角。
 *
 * 业务模块、页面与 SSE 桥接器只能从这里取 key / 匹配器，禁止手写裸数组字面量（由 architecture.test.ts 守卫）。
 */

export type NodeId = string | null;

const scope = (nodeId: NodeId): string => nodeId ?? LOCAL_HOST_ID;

export const queryKeys = {
  host: {
    /** 某节点的全部宿主机域缓存（仅用于节点级整体清理，SSE 不使用） */
    all: (nodeId: NodeId) => ["host", scope(nodeId)] as const,
    services: {
      all: (nodeId: NodeId) => ["host", scope(nodeId), "services"] as const,
      list: (nodeId: NodeId) => ["host", scope(nodeId), "services", "list"] as const,
      candidates: (nodeId: NodeId) => ["host", scope(nodeId), "services", "candidates"] as const,
      templates: (nodeId: NodeId) => ["host", scope(nodeId), "services", "templates"] as const,
      detail: (nodeId: NodeId, name: string) => ["host", scope(nodeId), "services", "detail", name] as const,
      unit: (nodeId: NodeId, name: string) => ["host", scope(nodeId), "services", "detail", name, "unit"] as const,
      panel: (nodeId: NodeId, name: string, panel: string) =>
        ["host", scope(nodeId), "services", "detail", name, "panel", panel] as const,
      backups: (nodeId: NodeId, name: string) => ["host", scope(nodeId), "services", "detail", name, "backups"] as const,
      composeHistory: (nodeId: NodeId, name: string) =>
        ["host", scope(nodeId), "services", "detail", name, "compose", "history"] as const,
      composeFiles: (nodeId: NodeId, name: string) =>
        ["host", scope(nodeId), "services", "detail", name, "compose", "files"] as const,
      composeVersion: (nodeId: NodeId, name: string, version: number) =>
        ["host", scope(nodeId), "services", "detail", name, "compose", "version", version] as const,
      roots: (nodeId: NodeId) => ["host", scope(nodeId), "services", "roots"] as const,
      rootsIfAllowed: (nodeId: NodeId, allowed: boolean) =>
        ["host", scope(nodeId), "services", "roots", allowed] as const,
    },
    runtimes: {
      all: (nodeId: NodeId) => ["host", scope(nodeId), "runtimes"] as const,
      list: (nodeId: NodeId) => ["host", scope(nodeId), "runtimes", "list"] as const,
      engine: (nodeId: NodeId) => ["host", scope(nodeId), "runtimes", "engine"] as const,
      inventory: (nodeId: NodeId) => ["host", scope(nodeId), "runtimes", "inventory"] as const,
      disk: (nodeId: NodeId) => ["host", scope(nodeId), "runtimes", "disk"] as const,
    },
    discovery: {
      all: (nodeId: NodeId) => ["host", scope(nodeId), "discovery"] as const,
      items: (nodeId: NodeId) => ["host", scope(nodeId), "discovery", "items"] as const,
      findings: (nodeId: NodeId, openOnly: boolean) => ["host", scope(nodeId), "discovery", "findings", openOnly] as const,
      pending: (nodeId: NodeId) => ["host", scope(nodeId), "discovery", "pending"] as const,
    },
    serviceAlerts: {
      all: (nodeId: NodeId) => ["host", scope(nodeId), "service-alerts"] as const,
      alerts: (nodeId: NodeId) => ["host", scope(nodeId), "service-alerts", "alerts"] as const,
      catalogIfAllowed: (nodeId: NodeId, allowed: boolean) =>
        ["host", scope(nodeId), "service-alerts", "catalog", allowed] as const,
      series: (nodeId: NodeId, name: string, range: string, metrics: string) =>
        ["host", scope(nodeId), "service-alerts", "series", name, range, metrics] as const,
    },
    dashboard: {
      services: (nodeId: NodeId) => ["host", scope(nodeId), "dashboard", "services"] as const,
    },
    system: {
      config: (nodeId: NodeId) => ["host", scope(nodeId), "system", "config"] as const,
      status: (nodeId: NodeId) => ["host", scope(nodeId), "system", "status"] as const,
      health: (nodeId: NodeId) => ["host", scope(nodeId), "system", "health"] as const,
    },
    sites: {
      all: (nodeId: NodeId) => ["host", scope(nodeId), "sites"] as const,
      list: (nodeId: NodeId) => ["host", scope(nodeId), "sites", "list"] as const,
      status: (nodeId: NodeId) => ["host", scope(nodeId), "sites", "status"] as const,
    },
    certs: {
      all: (nodeId: NodeId) => ["host", scope(nodeId), "certs"] as const,
      list: (nodeId: NodeId) => ["host", scope(nodeId), "certs", "list"] as const,
      detail: (nodeId: NodeId, name: string) => ["host", scope(nodeId), "certs", "detail", name] as const,
    },
    users: {
      all: (nodeId: NodeId) => ["host", scope(nodeId), "users"] as const,
      list: (nodeId: NodeId) => ["host", scope(nodeId), "users", "list"] as const,
      detail: (nodeId: NodeId, name: string) => ["host", scope(nodeId), "users", "detail", name] as const,
      keys: (nodeId: NodeId, name: string) => ["host", scope(nodeId), "users", "detail", name, "keys"] as const,
    },
    sshd: (nodeId: NodeId) => ["host", scope(nodeId), "sshd"] as const,
    groups: {
      all: (nodeId: NodeId) => ["host", scope(nodeId), "groups"] as const,
      list: (nodeId: NodeId) => ["host", scope(nodeId), "groups", "list"] as const,
    },
    telemetry: {
      top: (nodeId: NodeId) => ["host", scope(nodeId), "telemetry", "top"] as const,
    },
  },
  hub: {
    all: ["hub"] as const,
    overview: {
      all: ["hub", "overview"] as const,
      health: ["hub", "overview", "health"] as const,
      telemetrySeries: (nodeIds: readonly string[]) => ["hub", "overview", "telemetry-series", nodeIds] as const,
    },
    dashboard: {
      all: ["hub", "dashboard"] as const,
      nodes: ["hub", "dashboard", "nodes"] as const,
      certs: ["hub", "dashboard", "certs"] as const,
      findings: ["hub", "dashboard", "findings"] as const,
      audit: ["hub", "dashboard", "audit"] as const,
    },
    fleet: {
      all: ["hub", "fleet"] as const,
      list: ["hub", "fleet", "list"] as const,
      directory: ["hub", "fleet", "directory"] as const,
      hubStatus: ["hub", "fleet", "hub"] as const,
      hubStatusRaw: ["hub", "fleet", "hub-raw"] as const,
      detail: (id: string) => ["hub", "fleet", "detail", id] as const,
      tokens: ["hub", "fleet", "tokens"] as const,
      telemetryTraffic: (month?: string) => ["hub", "fleet", "telemetry-traffic", month ?? "current"] as const,
      telemetryLatest: ["hub", "fleet", "telemetry-latest"] as const,
      telemetrySeries: (id: string, windowMinutes: number) =>
        ["hub", "fleet", "detail", id, "telemetry-series", windowMinutes] as const,
      dashboardSeries: (windowMinutes: number, nodeIds: string) =>
        ["hub", "fleet", "dashboard-series", windowMinutes, nodeIds] as const,
    },
    syncRestore: {
      all: ["hub", "sync-restore"] as const,
      syncJobs: ["hub", "sync-restore", "sync"] as const,
      syncJob: (id: string) => ["hub", "sync-restore", "sync", id] as const,
      restoreJobs: ["hub", "sync-restore", "restore"] as const,
      restoreJob: (id: string) => ["hub", "sync-restore", "restore", id] as const,
    },
    certs: {
      all: ["hub", "certs"] as const,
      list: ["hub", "certs", "list"] as const,
      detail: (name: string) => ["hub", "certs", "detail", name] as const,
      channel: ["hub", "certs", "channel"] as const,
      caFingerprint: (ca: string) => ["hub", "certs", "ca-fp", ca] as const,
    },
    sites: {
      all: ["hub", "sites"] as const,
      list: ["hub", "sites", "list"] as const,
      status: ["hub", "sites", "status"] as const,
    },
    identity: {
      all: ["hub", "identity"] as const,
      accounts: ["hub", "identity", "accounts"] as const,
      roles: ["hub", "identity", "roles"] as const,
      role: (name: string) => ["hub", "identity", "role", name] as const,
      remoteCerts: ["hub", "identity", "remoteCerts"] as const,
      tokens: ["hub", "identity", "tokens"] as const,
    },
    sso: {
      all: ["hub", "sso"] as const,
      accounts: ["hub", "sso", "accounts"] as const,
      sessions: ["hub", "sso", "sessions"] as const,
      oidcClients: ["hub", "sso", "oidc-clients"] as const,
      oidcKeys: ["hub", "sso", "oidc-keys"] as const,
    },
    jit: {
      all: ["hub", "jit"] as const,
      grants: (nodeId?: string) => ["hub", "jit", nodeId ?? "all"] as const,
    },
    backups: {
      all: ["hub", "backups"] as const,
      status: ["hub", "backups", "status"] as const,
      targets: ["hub", "backups", "targets"] as const,
      policies: ["hub", "backups", "policies"] as const,
      runs: (params: unknown) => ["hub", "backups", "runs", params] as const,
      snapshots: (params: unknown) => ["hub", "backups", "snapshots", params] as const,
      recoveryKey: ["hub", "backups", "recovery-key"] as const,
    },
    alertDelivery: {
      all: ["hub", "alert-delivery"] as const,
      pipelineStatus: ["hub", "alert-delivery", "pipeline-status"] as const,
      deliveries: (params: unknown) => ["hub", "alert-delivery", "deliveries", params] as const,
      deliveryDetail: (id: string) => ["hub", "alert-delivery", "delivery", id] as const,
      channels: ["hub", "alert-delivery", "channels"] as const,
      routes: ["hub", "alert-delivery", "routes"] as const,
      silences: ["hub", "alert-delivery", "silences"] as const,
      inhibits: ["hub", "alert-delivery", "inhibits"] as const,
    },
    audit: {
      all: ["hub", "audit"] as const,
      verify: (layer: string) => ["hub", "audit", "verify", layer] as const,
      authz: (filter: unknown, tick?: number) =>
        tick === undefined ? (["hub", "audit", "authz", filter] as const) : (["hub", "audit", "authz", filter, tick] as const),
      exec: (filter: unknown, tick: number) => ["hub", "audit", "exec", filter, tick] as const,
    },
    system: {
      all: ["hub", "system"] as const,
      config: ["hub", "system", "config"] as const,
    },
    session: {
      all: ["hub", "session"] as const,
      list: (account: string) => ["hub", "session", "list", account] as const,
    },
  },
} as const;

/** 查询匹配器：只读 queryKey，可直接作为 invalidateQueries / refetchQueries 的 predicate。 */
export type QueryMatcher = (query: { readonly queryKey: QueryKey }) => boolean;

/** 前缀匹配（与 TanStack 默认的 partial 匹配语义一致，但限定在同一命名空间内）。 */
export function matchKey(prefix: QueryKey): QueryMatcher {
  return ({ queryKey }) => prefix.every((part, i) => queryKey[i] === part);
}

/** 任一匹配器命中即命中。 */
export function matchAny(...matchers: readonly QueryMatcher[]): QueryMatcher {
  return (query) => matchers.some((m) => m(query));
}

/** 宿主机域：任意节点下的某个域（domain 为 key 的第 3 段，如 services / runtimes / monitoring）。 */
export function matchHostDomain(domain: string, sub?: (queryKey: QueryKey) => boolean): QueryMatcher {
  return ({ queryKey }) => queryKey[0] === "host" && queryKey[2] === domain && (sub ? sub(queryKey) : true);
}

export const queryMatchers = {
  /** 任意节点的服务清单类查询（列表、候选、模板），不含任何服务详情 */
  hostServiceLists: matchHostDomain("services", (k) => k[3] !== "detail"),
  /** 任意节点下某个服务的详情及其子资源（unit / panel / backups / compose） */
  hostServiceDetail: (name: string): QueryMatcher =>
    matchHostDomain("services", (k) => k[3] === "detail" && k[4] === name),
  hostServices: matchHostDomain("services"),
  hostRuntimes: matchHostDomain("runtimes"),
  hostDiscovery: matchHostDomain("discovery"),
  hostServiceAlerts: matchHostDomain("service-alerts"),
  /** 任意节点的待确认发现对象 */
  hostDiscoveryPending: matchHostDomain("discovery", (k) => k[3] === "pending"),
  hostDashboardServices: matchHostDomain("dashboard", (k) => k[3] === "services"),
  hostSites: matchHostDomain("sites"),
  hostCerts: matchHostDomain("certs"),
  hostSystem: matchHostDomain("system"),
  hostUsers: matchHostDomain("users"),
  hostUserDetail: (name: string): QueryMatcher =>
    matchHostDomain("users", (k) => k[3] === "detail" && k[4] === name),
  hostUserKeys: (name: string): QueryMatcher =>
    matchHostDomain("users", (k) => k[3] === "detail" && k[4] === name && k[5] === "keys"),
  hostSshd: matchHostDomain("sshd"),
  hostGroups: matchHostDomain("groups"),
  hubDomain: (domain: string): QueryMatcher => ({ queryKey }) => queryKey[0] === "hub" && queryKey[1] === domain,
  /** 大盘手动刷新：大盘自身查询 + 大盘遥测序列 + 集群最新遥测 */
  dashboardRefresh: (({ queryKey }) =>
    (queryKey[0] === "hub" && queryKey[1] === "dashboard") ||
    (queryKey[0] === "host" && queryKey[2] === "dashboard") ||
    queryKey.includes("dashboard-series") ||
    queryKey.includes("telemetry-latest")) as QueryMatcher,
} as const;
