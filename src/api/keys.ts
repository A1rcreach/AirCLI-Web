/**
 * 统一的 TanStack Query Key 工厂：
 * - host(nodeId, ...)：宿主机域数据，严格绑定当前目标节点（local | node_id），切节点自动隔离缓存；
 * - hub(...)：控制面全局数据，始终来自 Hub 视角。
 */
export const queryKeys = {
  host: (nodeId: string | null) => ["host", nodeId ?? "local"] as const,
  services: (nodeId: string | null) => ["host", nodeId ?? "local", "services"] as const,
  serviceDetail: (nodeId: string | null, name: string) => ["host", nodeId ?? "local", "services", name] as const,
  runtimes: (nodeId: string | null) => ["host", nodeId ?? "local", "runtimes"] as const,
  discovery: (nodeId: string | null) => ["host", nodeId ?? "local", "discovery"] as const,

  hub: ["hub"] as const,
  overview: ["hub", "overview"] as const,
  nodes: ["hub", "nodes"] as const,
  nodeDetail: (id: string) => ["hub", "nodes", id] as const,
  nodeTelemetryTraffic: (month?: string) => ["hub", "nodes", "telemetry-traffic", month ?? "current"] as const,
  jit: (nodeId?: string) => ["hub", "jit", nodeId ?? "all"] as const,
  sites: ["hub", "sites"] as const,
  certs: ["hub", "certs"] as const,
  identity: ["hub", "identity"] as const,
  sso: ["hub", "sso"] as const,
  audit: ["hub", "audit"] as const,
  system: ["hub", "system"] as const,
};
