/**
 * 四层空间拓扑纯数据模型与关系组装：网关 → 证书 → 服务 → 节点。
 * 零 UI、零业务模块反向依赖，仅接受结构化只读数据，严格真实优先、不编造虚假线上边。
 */

export const TOPOLOGY_LAYERS = ["gateway", "certificate", "service", "node"] as const;
export type TopologyLayer = (typeof TOPOLOGY_LAYERS)[number];

export type TopologyTone = "healthy" | "expiring" | "warning" | "danger" | "neutral";

export type TopologyGapKind = "no_cert" | "missing_cert" | "unmatched_upstream";

export interface TopologyGap {
  id: string;
  nodeId: string;
  kind: TopologyGapKind;
  params: Record<string, string>;
}

export interface TopologyMetaEntry {
  labelKey:
    | "topology.meta.hosts"
    | "topology.meta.routes"
    | "topology.meta.consoleRoute"
    | "topology.meta.gatewayPhase"
    | "topology.meta.issuer"
    | "topology.meta.expiry"
    | "topology.meta.domains"
    | "topology.meta.runtime"
    | "topology.meta.phase"
    | "topology.meta.ports"
    | "topology.meta.nodeStatus"
    | "topology.meta.region"
    | "topology.meta.role";
  value: string;
  mono?: boolean;
}

export interface TopologyNode {
  id: string;
  layer: TopologyLayer;
  entityName: string;
  label: string;
  subtitle: string;
  tone: TopologyTone;
  badgeText?: string;
  /** 证书剩余天数（<=0 表示已过期），供 UI 按当前语言格式化 */
  certDaysLeft?: number;
  meta: readonly TopologyMetaEntry[];
}

export interface TopologyEdge {
  id: string;
  from: string;
  to: string;
  tone: TopologyTone;
  label?: string;
  directNoTls?: boolean;
}

export interface TopologyGraph {
  nodes: readonly TopologyNode[];
  edges: readonly TopologyEdge[];
  gaps: readonly TopologyGap[];
  resolvedHostNodeId: string | null;
}

export interface TopologyLineage {
  focusId: string;
  relatedNodeIds: ReadonlySet<string>;
  relatedEdgeIds: ReadonlySet<string>;
  upstreamNodes: readonly TopologyNode[];
  downstreamNodes: readonly TopologyNode[];
}

export interface TopologyGatewayRouteInput {
  readonly path: string;
  readonly upstream: string;
}

export interface TopologyGatewaySiteInput {
  readonly name: string;
  readonly hosts: readonly string[];
  readonly cert: string;
  readonly routes: readonly TopologyGatewayRouteInput[];
}

export interface TopologyGatewayStatusInput {
  readonly phase: string;
}

export interface TopologyCertInput {
  readonly name: string;
  readonly domains: readonly string[];
  readonly issuer: string;
  readonly notAfter: number;
}

export interface TopologyServiceInput {
  readonly name: string;
  readonly runtime: string;
  readonly phase: string;
  readonly ports: readonly number[];
  readonly listeningPorts: readonly number[];
  readonly target: string;
}

export interface TopologyNodeInput {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly labels: Readonly<Record<string, string>>;
}

export interface BuildTopologyInput {
  sites?: readonly TopologyGatewaySiteInput[] | null;
  gatewayStatus?: TopologyGatewayStatusInput | null;
  certs?: readonly TopologyCertInput[] | null;
  services?: readonly TopologyServiceInput[] | null;
  nodes?: readonly TopologyNodeInput[] | null;
  currentHostId: string;
  /** 当前 Unix 时间（毫秒） */
  nowMs: number;
}

const DAY_MS = 86_400_000;

export function makeNodeId(layer: TopologyLayer, name: string): string {
  return `${layer}:${name}`;
}

function certDaysLeft(notAfterSec: number, nowMs: number): number {
  return Math.ceil((notAfterSec * 1000 - nowMs) / DAY_MS);
}

function certTone(notAfterSec: number, nowMs: number): TopologyTone {
  const days = certDaysLeft(notAfterSec, nowMs);
  if (days <= 0 || days <= 7) return "danger";
  if (days <= 30) return "expiring";
  return "healthy";
}

function serviceTone(phase: string): TopologyTone {
  if (phase === "running") return "healthy";
  if (phase === "failed") return "danger";
  if (phase === "degraded" || phase === "starting") return "warning";
  return "neutral";
}

function hostNodeTone(status: string): TopologyTone {
  if (status === "online") return "healthy";
  if (status === "offline") return "danger";
  if (status === "joining" || status === "degraded") return "warning";
  return "neutral";
}

function worstTone(a: TopologyTone, b: TopologyTone): TopologyTone {
  const rank: Record<TopologyTone, number> = {
    danger: 4,
    warning: 3,
    expiring: 2,
    healthy: 1,
    neutral: 0,
  };
  return rank[a] >= rank[b] ? a : b;
}

/** 从网关 route upstream 解析 TCP 端口或 unix socket 服务名线索 */
export function matchServicesForUpstream(
  upstream: string,
  services: readonly TopologyServiceInput[],
): readonly TopologyServiceInput[] {
  const trimmed = upstream.trim();
  if (!trimmed || trimmed === "console") return [];

  if (trimmed.startsWith("unix:")) {
    const segs = trimmed.slice(5).split("/").filter(Boolean);
    const stem = segs.at(-1)?.replace(/\.sock$/i, "");
    const parent = segs.length >= 2 ? segs[segs.length - 2] : undefined;
    const hit = services.find((s) => s.name === stem || (parent !== undefined && s.name === parent));
    return hit ? [hit] : [];
  }

  const portMatch = trimmed.match(/:(\d+)$/);
  if (!portMatch) return [];
  const port = Number(portMatch[1]);
  if (!Number.isFinite(port) || port <= 0) return [];

  const byListening = services.filter((s) => s.listeningPorts.includes(port));
  if (byListening.length > 0) return byListening;
  return services.filter((s) => s.ports.includes(port));
}

function resolveDefaultHostNode(
  nodes: readonly TopologyNodeInput[],
  currentHostId: string,
): TopologyNodeInput | null {
  if (nodes.length === 0) return null;
  const exact = nodes.find((n) => n.id === currentHostId || n.name === currentHostId);
  if (exact) return exact;
  if (currentHostId === "local") {
    const hub = nodes.find((n) => n.labels.role === "hub");
    if (hub) return hub;
    return nodes[0] ?? null;
  }
  return null;
}

/**
 * 组装四层有向拓扑图。
 * - 只根据真实契约字段建立连线，绝不伪造线上关系；
 * - 缺失证书、未匹配路由等显式写入 gaps，并在边/节点上标示真实语义。
 */
export function buildTopologyGraph(input: BuildTopologyInput): TopologyGraph {
  const sites = input.sites ?? [];
  const certs = input.certs ?? [];
  const services = input.services ?? [];
  const rawNodes = input.nodes ?? [];
  const nowMs = input.nowMs;

  const nodes: TopologyNode[] = [];
  const edges: TopologyEdge[] = [];
  const gaps: TopologyGap[] = [];
  const nodeMap = new Map<string, TopologyNode>();
  const edgeSet = new Set<string>();

  const addNode = (node: TopologyNode) => {
    if (!nodeMap.has(node.id)) {
      nodeMap.set(node.id, node);
      nodes.push(node);
    }
  };

  const addEdge = (edge: Omit<TopologyEdge, "id">) => {
    const id = `${edge.from}->${edge.to}`;
    if (edgeSet.has(id)) return;
    edgeSet.add(id);
    edges.push({ id, ...edge });
  };

  const certByName = new Map(certs.map((c) => [c.name, c]));
  const referencedCertNames = new Set<string>();
  const referencedServiceNames = new Set<string>();

  const gwPhase = input.gatewayStatus?.phase ?? "";
  const gwDaemonTone: TopologyTone =
    gwPhase === "backoff" || gwPhase === "stopped"
      ? "danger"
      : gwPhase === "starting"
        ? "warning"
        : "healthy";

  // 1. 网关层与上游匹配收集
  for (const site of sites) {
    const gwId = makeNodeId("gateway", site.name);
    const hasConsoleRoute = site.routes.some((r) => r.upstream === "console");
    let siteTone: TopologyTone = gwDaemonTone;

    const certRecord = site.cert ? certByName.get(site.cert) : undefined;
    if (!site.cert) {
      siteTone = worstTone(siteTone, "warning");
      gaps.push({
        id: `gap:nocert:${site.name}`,
        nodeId: gwId,
        kind: "no_cert",
        params: { site: site.name },
      });
    } else if (!certRecord) {
      siteTone = worstTone(siteTone, "danger");
      gaps.push({
        id: `gap:missingcert:${site.name}:${site.cert}`,
        nodeId: gwId,
        kind: "missing_cert",
        params: { site: site.name, cert: site.cert },
      });
    } else {
      referencedCertNames.add(certRecord.name);
      siteTone = worstTone(siteTone, certTone(certRecord.notAfter, nowMs));
    }

    const matchedServicesForSite: { svc: TopologyServiceInput; path: string }[] = [];
    for (const route of site.routes) {
      if (route.upstream === "console") continue;
      const hits = matchServicesForUpstream(route.upstream, services);
      if (hits.length === 0) {
        gaps.push({
          id: `gap:upstream:${site.name}:${route.path}:${route.upstream}`,
          nodeId: gwId,
          kind: "unmatched_upstream",
          params: { path: route.path, upstream: route.upstream },
        });
      } else {
        for (const svc of hits) {
          referencedServiceNames.add(svc.name);
          matchedServicesForSite.push({ svc, path: route.path });
        }
      }
    }

    const meta: TopologyMetaEntry[] = [
      { labelKey: "topology.meta.hosts", value: site.hosts.join(", ") || site.name, mono: true },
      { labelKey: "topology.meta.routes", value: String(site.routes.length), mono: true },
    ];
    if (hasConsoleRoute) {
      meta.push({ labelKey: "topology.meta.consoleRoute", value: "console", mono: true });
    }
    if (gwPhase) {
      meta.push({ labelKey: "topology.meta.gatewayPhase", value: gwPhase, mono: true });
    }

    addNode({
      id: gwId,
      layer: "gateway",
      entityName: site.name,
      label: site.name,
      subtitle: site.hosts[0] ?? site.name,
      tone: siteTone,
      badgeText: site.cert ? undefined : "HTTP",
      meta,
    });

    if (certRecord) {
      const certId = makeNodeId("certificate", certRecord.name);
      const cTone = certTone(certRecord.notAfter, nowMs);
      const days = certDaysLeft(certRecord.notAfter, nowMs);
      addNode({
        id: certId,
        layer: "certificate",
        entityName: certRecord.name,
        label: certRecord.name,
        subtitle: certRecord.issuer || certRecord.name,
        tone: cTone,
        certDaysLeft: days,
        badgeText: days <= 0 ? "!" : `${days}d`,
        meta: [
          { labelKey: "topology.meta.issuer", value: certRecord.issuer || "—" },
          { labelKey: "topology.meta.expiry", value: String(days), mono: true },
          { labelKey: "topology.meta.domains", value: certRecord.domains.join(", ") || certRecord.name, mono: true },
        ],
      });

      addEdge({
        from: gwId,
        to: certId,
        tone: worstTone(gwDaemonTone, cTone),
      });

      for (const { svc, path } of matchedServicesForSite) {
        const svcId = makeNodeId("service", svc.name);
        addEdge({
          from: certId,
          to: svcId,
          tone: worstTone(cTone, serviceTone(svc.phase)),
          label: path !== "/" ? path : undefined,
        });
      }
    } else {
      for (const { svc, path } of matchedServicesForSite) {
        const svcId = makeNodeId("service", svc.name);
        addEdge({
          from: gwId,
          to: svcId,
          tone: worstTone("warning", serviceTone(svc.phase)),
          label: path !== "/" ? path : undefined,
          directNoTls: true,
        });
      }
    }
  }

  // 2. 证书层补充：已过期或 7 天内紧急临期但尚未绑定的证书（最多补充 2 张，避免噪音）
  let extraCerts = 0;
  for (const cert of certs) {
    if (referencedCertNames.has(cert.name)) continue;
    const tone = certTone(cert.notAfter, nowMs);
    if (tone !== "danger") continue;
    if (extraCerts >= 2) break;
    extraCerts += 1;
    const days = certDaysLeft(cert.notAfter, nowMs);
    addNode({
      id: makeNodeId("certificate", cert.name),
      layer: "certificate",
      entityName: cert.name,
      label: cert.name,
      subtitle: cert.issuer || cert.name,
      tone,
      certDaysLeft: days,
      badgeText: days <= 0 ? "!" : `${days}d`,
      meta: [
        { labelKey: "topology.meta.issuer", value: cert.issuer || "—" },
        { labelKey: "topology.meta.expiry", value: String(days), mono: true },
        { labelKey: "topology.meta.domains", value: cert.domains.join(", ") || cert.name, mono: true },
      ],
    });
  }

  // 3. 节点层：保留真实联邦节点；单机无节点列表时，若有服务则兜底一个当前宿主机节点
  const defaultHost = resolveDefaultHostNode(rawNodes, input.currentHostId);
  const hostByKey = new Map<string, TopologyNodeInput>();
  for (const n of rawNodes) {
    hostByKey.set(n.id, n);
    if (n.name) hostByKey.set(n.name, n);
  }

  const resolvedHostNodeId = defaultHost
    ? makeNodeId("node", defaultHost.id)
    : services.length > 0
      ? makeNodeId("node", input.currentHostId)
      : null;

  for (const n of rawNodes) {
    const meta: TopologyMetaEntry[] = [
      { labelKey: "topology.meta.nodeStatus", value: n.status, mono: true },
    ];
    if (n.labels.role) meta.push({ labelKey: "topology.meta.role", value: n.labels.role, mono: true });
    if (n.labels.region) meta.push({ labelKey: "topology.meta.region", value: n.labels.region, mono: true });

    addNode({
      id: makeNodeId("node", n.id),
      layer: "node",
      entityName: n.id,
      label: n.name || n.id,
      subtitle: [n.labels.role, n.labels.region].filter(Boolean).join(" · ") || n.id,
      tone: hostNodeTone(n.status),
      badgeText: n.status === "offline" ? "OFF" : undefined,
      meta,
    });
  }

  if (rawNodes.length === 0 && resolvedHostNodeId) {
    addNode({
      id: resolvedHostNodeId,
      layer: "node",
      entityName: input.currentHostId,
      label: input.currentHostId,
      subtitle: input.currentHostId,
      tone: "healthy",
      meta: [{ labelKey: "topology.meta.nodeStatus", value: "online", mono: true }],
    });
  }

  // 4. 服务层：优先展示网关关联服务 + 故障/降级服务 + 其余运行中核心服务（上限控制保持画布呼吸感）
  const priorityServices = [
    ...services.filter((s) => referencedServiceNames.has(s.name)),
    ...services.filter(
      (s) => !referencedServiceNames.has(s.name) && (s.phase === "failed" || s.phase === "degraded"),
    ),
    ...services.filter(
      (s) =>
        !referencedServiceNames.has(s.name) &&
        s.phase !== "failed" &&
        s.phase !== "degraded" &&
        s.phase !== "absent",
    ),
  ];
  const visibleServices = priorityServices.slice(0, 7);

  for (const svc of visibleServices) {
    const svcId = makeNodeId("service", svc.name);
    const sTone = serviceTone(svc.phase);
    const ports = svc.listeningPorts.length > 0 ? svc.listeningPorts : svc.ports;
    const portStr = ports.length > 0 ? ports.map((p) => `:${p}`).join(" ") : "—";

    addNode({
      id: svcId,
      layer: "service",
      entityName: svc.name,
      label: svc.name,
      subtitle: `${svc.runtime} · ${portStr}`,
      tone: sTone,
      badgeText: svc.phase === "failed" ? "ERR" : svc.phase === "degraded" ? "DEG" : undefined,
      meta: [
        { labelKey: "topology.meta.runtime", value: svc.runtime, mono: true },
        { labelKey: "topology.meta.phase", value: svc.phase, mono: true },
        { labelKey: "topology.meta.ports", value: portStr, mono: true },
      ],
    });

    const targetHost = svc.target ? hostByKey.get(svc.target) : defaultHost;
    const targetNodeId = targetHost ? makeNodeId("node", targetHost.id) : resolvedHostNodeId;
    if (targetNodeId && nodeMap.has(targetNodeId)) {
      const targetTone = nodeMap.get(targetNodeId)?.tone ?? "healthy";
      addEdge({
        from: svcId,
        to: targetNodeId,
        tone: worstTone(sTone, targetTone),
      });
    }
  }

  // 过滤任何悬空边（防御性保证图一致性）
  const validEdges = edges.filter((e) => nodeMap.has(e.from) && nodeMap.has(e.to));

  return {
    nodes,
    edges: validEdges,
    gaps,
    resolvedHostNodeId,
  };
}

/**
 * 追踪指定节点的完整上游与下游有向链路（环安全 BFS）。
 * 返回聚焦节点、全部关联节点/边集合，以及按拓扑层排序的上游与下游节点列表。
 */
export function traceLineage(graph: TopologyGraph, focusId: string): TopologyLineage | null {
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  if (!nodeMap.has(focusId)) return null;

  const incoming = new Map<string, TopologyEdge[]>();
  const outgoing = new Map<string, TopologyEdge[]>();
  for (const edge of graph.edges) {
    const outList = outgoing.get(edge.from) ?? [];
    outList.push(edge);
    outgoing.set(edge.from, outList);

    const inList = incoming.get(edge.to) ?? [];
    inList.push(edge);
    incoming.set(edge.to, inList);
  }

  const relatedNodeIds = new Set<string>([focusId]);
  const relatedEdgeIds = new Set<string>();
  const upstreamIds = new Set<string>();
  const downstreamIds = new Set<string>();

  // 向上游 BFS
  const upQueue = [focusId];
  while (upQueue.length > 0) {
    const cur = upQueue.shift();
    if (!cur) continue;
    for (const edge of incoming.get(cur) ?? []) {
      relatedEdgeIds.add(edge.id);
      if (!upstreamIds.has(edge.from) && edge.from !== focusId) {
        upstreamIds.add(edge.from);
        relatedNodeIds.add(edge.from);
        upQueue.push(edge.from);
      }
    }
  }

  // 向下游 BFS
  const downQueue = [focusId];
  while (downQueue.length > 0) {
    const cur = downQueue.shift();
    if (!cur) continue;
    for (const edge of outgoing.get(cur) ?? []) {
      relatedEdgeIds.add(edge.id);
      if (!downstreamIds.has(edge.to) && edge.to !== focusId) {
        downstreamIds.add(edge.to);
        relatedNodeIds.add(edge.to);
        downQueue.push(edge.to);
      }
    }
  }

  const layerOrder = (id: string) => {
    const node = nodeMap.get(id);
    return node ? TOPOLOGY_LAYERS.indexOf(node.layer) : 99;
  };

  const upstreamNodes = [...upstreamIds]
    .map((id) => nodeMap.get(id))
    .filter((n): n is TopologyNode => Boolean(n))
    .sort((a, b) => layerOrder(a.id) - layerOrder(b.id) || a.label.localeCompare(b.label));

  const downstreamNodes = [...downstreamIds]
    .map((id) => nodeMap.get(id))
    .filter((n): n is TopologyNode => Boolean(n))
    .sort((a, b) => layerOrder(a.id) - layerOrder(b.id) || a.label.localeCompare(b.label));

  return {
    focusId,
    relatedNodeIds,
    relatedEdgeIds,
    upstreamNodes,
    downstreamNodes,
  };
}
