/**
 * 纯确定性四层有向拓扑布局引擎（网关 → 证书 → 服务 → 节点）。
 * 使用两轮重心排序（barycenter heuristic）最小化边交叉，输出节点几何坐标、平滑三次贝塞尔路径与包围盒。
 * 零 DOM 依赖，可独立单测并同时服务于全局全屏画布与单机总览轻量缩略预览。
 */

import { TOPOLOGY_LAYERS, type TopologyEdge, type TopologyGraph, type TopologyLayer, type TopologyNode } from "./model";

export interface PositionedNode {
  node: TopologyNode;
  x: number;
  y: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export interface PositionedEdge {
  edge: TopologyEdge;
  path: string;
  labelX: number;
  labelY: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  detoured: boolean;
  samples: readonly { readonly x: number; readonly y: number }[];
}

export interface LayerColumn {
  layer: TopologyLayer;
  x: number;
  width: number;
  count: number;
}

export interface TopologyBounds {
  width: number;
  height: number;
}

export interface TopologyLayout {
  nodes: readonly PositionedNode[];
  edges: readonly PositionedEdge[];
  columns: readonly LayerColumn[];
  bounds: TopologyBounds;
}

export interface LayoutOptions {
  nodeWidth?: number;
  nodeHeight?: number;
  columnGap?: number;
  rowGap?: number;
  paddingX?: number;
  paddingY?: number;
  headerHeight?: number;
}

const DEFAULT_OPTIONS: Required<LayoutOptions> = {
  nodeWidth: 196,
  nodeHeight: 56,
  columnGap: 96,
  rowGap: 16,
  paddingX: 36,
  paddingY: 24,
  headerHeight: 38,
};

export function layoutTopology(graph: TopologyGraph, opts?: LayoutOptions): TopologyLayout {
  const cfg = { ...DEFAULT_OPTIONS, ...opts };

  const byLayer = new Map<TopologyLayer, TopologyNode[]>();
  for (const layer of TOPOLOGY_LAYERS) byLayer.set(layer, []);
  for (const node of graph.nodes) {
    byLayer.get(node.layer)?.push(node);
  }

  // 初始按字母序稳定排序
  for (const list of byLayer.values()) {
    list.sort((a, b) => a.label.localeCompare(b.label));
  }

  // 邻接索引用于重心排序
  const neighbors = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const f = neighbors.get(edge.from) ?? [];
    f.push(edge.to);
    neighbors.set(edge.from, f);
    const t = neighbors.get(edge.to) ?? [];
    t.push(edge.from);
    neighbors.set(edge.to, t);
  }

  const orderIndex = () => {
    const idx = new Map<string, number>();
    for (const layer of TOPOLOGY_LAYERS) {
      const list = byLayer.get(layer) ?? [];
      list.forEach((n, i) => idx.set(n.id, i));
    }
    return idx;
  };

  const sortLayerByBarycenter = (layer: TopologyLayer, refLayer: TopologyLayer) => {
    const list = byLayer.get(layer);
    const refList = byLayer.get(refLayer);
    if (!list || !refList || list.length <= 1 || refList.length === 0) return;
    const refSet = new Set(refList.map((n) => n.id));
    const idx = orderIndex();
    const score = (node: TopologyNode): number => {
      const linked = (neighbors.get(node.id) ?? []).filter((id) => refSet.has(id));
      if (linked.length === 0) return (idx.get(node.id) ?? 0) + 1000;
      const sum = linked.reduce((acc, id) => acc + (idx.get(id) ?? 0), 0);
      return sum / linked.length;
    };
    list.sort((a, b) => score(a) - score(b) || a.label.localeCompare(b.label));
  };

  // 两轮左右往返重心排序，显著减少连线交叉
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < TOPOLOGY_LAYERS.length; i++) {
      const cur = TOPOLOGY_LAYERS[i];
      const prev = TOPOLOGY_LAYERS[i - 1];
      if (cur && prev) sortLayerByBarycenter(cur, prev);
    }
    for (let i = TOPOLOGY_LAYERS.length - 2; i >= 0; i--) {
      const cur = TOPOLOGY_LAYERS[i];
      const next = TOPOLOGY_LAYERS[i + 1];
      if (cur && next) sortLayerByBarycenter(cur, next);
    }
  }

  const maxRows = Math.max(1, ...TOPOLOGY_LAYERS.map((l) => (byLayer.get(l) ?? []).length));
  const contentHeight = maxRows * cfg.nodeHeight + Math.max(0, maxRows - 1) * cfg.rowGap;
  const totalWidth =
    cfg.paddingX * 2 +
    TOPOLOGY_LAYERS.length * cfg.nodeWidth +
    (TOPOLOGY_LAYERS.length - 1) * cfg.columnGap;
  const totalHeight = cfg.paddingY * 2 + cfg.headerHeight + contentHeight;

  const positionedNodes: PositionedNode[] = [];
  const positionedById = new Map<string, PositionedNode>();
  const columns: LayerColumn[] = [];

  TOPOLOGY_LAYERS.forEach((layer, colIdx) => {
    const list = byLayer.get(layer) ?? [];
    const colX = cfg.paddingX + colIdx * (cfg.nodeWidth + cfg.columnGap);
    columns.push({ layer, x: colX, width: cfg.nodeWidth, count: list.length });

    const colHeight = list.length * cfg.nodeHeight + Math.max(0, list.length - 1) * cfg.rowGap;
    const startY = cfg.paddingY + cfg.headerHeight + (contentHeight - colHeight) / 2;

    list.forEach((node, rowIdx) => {
      const y = startY + rowIdx * (cfg.nodeHeight + cfg.rowGap);
      const pn: PositionedNode = {
        node,
        x: colX,
        y,
        width: cfg.nodeWidth,
        height: cfg.nodeHeight,
        cx: colX + cfg.nodeWidth / 2,
        cy: y + cfg.nodeHeight / 2,
      };
      positionedNodes.push(pn);
      positionedById.set(node.id, pn);
    });
  });

  const positionedEdges: PositionedEdge[] = [];
  for (const edge of graph.edges) {
    const from = positionedById.get(edge.from);
    const to = positionedById.get(edge.to);
    if (!from || !to) continue;
    const route = routeTopologyEdge(edge, {
      nodes: positionedNodes,
      columns,
      bounds: { width: totalWidth, height: totalHeight },
    });
    positionedEdges.push({ edge, ...route });
  }

  const fitted = fitBoundsToRoutes(positionedNodes, positionedEdges, columns, {
    width: totalWidth,
    height: totalHeight,
  });

  return {
    nodes: fitted.nodes,
    edges: fitted.edges,
    columns: fitted.columns,
    bounds: fitted.bounds,
  };
}

export interface TopologyEdgeRoute {
  path: string;
  labelX: number;
  labelY: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  /** 跨层边因穿过中间列卡片而改走空闲间隙 */
  detoured: boolean;
  samples: readonly { readonly x: number; readonly y: number }[];
}

interface RouteLayoutInput {
  nodes: readonly PositionedNode[];
  columns: readonly LayerColumn[];
  bounds: TopologyBounds;
}

const ROUTE_CLEARANCE = 7;
const LABEL_HALF_W = 36;
const LABEL_HALF_H = 12;

function layerIndex(layer: TopologyLayer): number {
  return TOPOLOGY_LAYERS.indexOf(layer);
}

function cubicPoint(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  t: number,
): { x: number; y: number } {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

function sampleCubic(
  p0: { x: number; y: number },
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  steps = 24,
): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i <= steps; i++) out.push(cubicPoint(p0, p1, p2, p3, i / steps));
  return out;
}

function adjacentCubic(startX: number, startY: number, endX: number, endY: number): TopologyEdgeRoute {
  const dx = Math.max(40, (endX - startX) * 0.46);
  const p0 = { x: startX, y: startY };
  const p1 = { x: startX + dx, y: startY };
  const p2 = { x: endX - dx, y: endY };
  const p3 = { x: endX, y: endY };
  return {
    path: `M ${startX} ${startY} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${endX} ${endY}`,
    labelX: (startX + endX) / 2,
    labelY: (startY + endY) / 2 - 6,
    startX,
    startY,
    endX,
    endY,
    detoured: false,
    samples: sampleCubic(p0, p1, p2, p3),
  };
}

function inflatedHit(
  point: { x: number; y: number },
  box: PositionedNode,
  pad: number,
): boolean {
  return (
    point.x >= box.x - pad &&
    point.x <= box.x + box.width + pad &&
    point.y >= box.y - pad &&
    point.y <= box.y + box.height + pad
  );
}

function intermediateObstacles(
  from: PositionedNode,
  to: PositionedNode,
  nodes: readonly PositionedNode[],
): PositionedNode[] {
  const a = layerIndex(from.node.layer);
  const b = layerIndex(to.node.layer);
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return nodes.filter((n) => {
    const i = layerIndex(n.node.layer);
    return i > lo && i < hi && n.node.id !== from.node.id && n.node.id !== to.node.id;
  });
}

function channelCandidates(obstacles: readonly PositionedNode[]): number[] {
  if (obstacles.length === 0) return [];
  const ys: number[] = [];
  const byCol = new Map<number, PositionedNode[]>();
  for (const o of obstacles) {
    const list = byCol.get(o.x) ?? [];
    list.push(o);
    byCol.set(o.x, list);
  }
  const top = Math.min(...obstacles.map((o) => o.y));
  const bottom = Math.max(...obstacles.map((o) => o.y + o.height));
  ys.push(top - ROUTE_CLEARANCE - 6);
  ys.push(bottom + ROUTE_CLEARANCE + 6);
  for (const list of byCol.values()) {
    const sorted = [...list].sort((a, b) => a.y - b.y);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const next = sorted[i];
      if (!prev || !next) continue;
      const gapTop = prev.y + prev.height;
      const gapBottom = next.y;
      if (gapBottom - gapTop >= ROUTE_CLEARANCE * 2) {
        ys.push((gapTop + gapBottom) / 2);
      }
    }
  }
  return ys;
}

function channelIsFree(y: number, obstacles: readonly PositionedNode[]): boolean {
  return obstacles.every((o) => y <= o.y - ROUTE_CLEARANCE || y >= o.y + o.height + ROUTE_CLEARANCE);
}

/**
 * 单点几何真相：相邻层保持三次贝塞尔；跨层边若会穿过中间列卡片，则改走最近空闲间隙。
 * 画布与缩略预览都消费 layoutTopology 经此函数生成的路径，不各自计算。
 */
export function routeTopologyEdge(
  edge: TopologyEdge,
  layout: RouteLayoutInput,
): TopologyEdgeRoute {
  const from = layout.nodes.find((n) => n.node.id === edge.from);
  const to = layout.nodes.find((n) => n.node.id === edge.to);
  if (!from || !to) {
    return adjacentCubic(0, 0, 0, 0);
  }

  const startX = from.x + from.width;
  const startY = from.cy;
  const endX = to.x;
  const endY = to.cy;
  const span = Math.abs(layerIndex(to.node.layer) - layerIndex(from.node.layer));
  const base = adjacentCubic(startX, startY, endX, endY);
  if (span <= 1) return base;

  const obstacles = intermediateObstacles(from, to, layout.nodes);
  const crosses = base.samples.some((p) => obstacles.some((o) => inflatedHit(p, o, 3)));
  if (!crosses || obstacles.length === 0) return base;

  const refY = (startY + endY) / 2;
  const channels = channelCandidates(obstacles).filter((y) => channelIsFree(y, obstacles));
  if (channels.length === 0) return base;
  channels.sort((a, b) => Math.abs(a - refY) - Math.abs(b - refY) || a - b);
  const channelY = channels[0] ?? refY;

  const leftColX = Math.min(...obstacles.map((o) => o.x));
  const rightColX = Math.max(...obstacles.map((o) => o.x + o.width));
  const gutter = Math.max(10, Math.min(18, (leftColX - startX) * 0.35));
  const enterX = Math.max(startX + 8, leftColX - gutter);
  const exitX = Math.min(endX - 8, rightColX + gutter);

  const a = { x: startX, y: startY };
  const b = { x: enterX, y: channelY };
  const c = { x: exitX, y: channelY };
  const d = { x: endX, y: endY };

  const a1 = { x: startX + (enterX - startX) * 0.55, y: startY };
  const a2 = { x: startX + (enterX - startX) * 0.35, y: channelY };
  const d1 = { x: exitX + (endX - exitX) * 0.65, y: channelY };
  const d2 = { x: exitX + (endX - exitX) * 0.45, y: endY };

  const samples = [
    ...sampleCubic(a, a1, a2, b),
    ...sampleCubic(b, b, c, c, 12),
    ...sampleCubic(c, d1, d2, d),
  ];

  return {
    path: `M ${startX} ${startY} C ${a1.x} ${a1.y}, ${a2.x} ${a2.y}, ${enterX} ${channelY} L ${exitX} ${channelY} C ${d1.x} ${d1.y}, ${d2.x} ${d2.y}, ${endX} ${endY}`,
    labelX: (enterX + exitX) / 2,
    labelY: channelY - 14,
    startX,
    startY,
    endX,
    endY,
    detoured: true,
    samples,
  };
}

function shiftPath(path: string, dx: number, dy: number): string {
  if (dx === 0 && dy === 0) return path;
  const tokens = path.split(/\s+/);
  const out: string[] = [];
  let coord = 0;
  for (const token of tokens) {
    if (token === "M" || token === "C" || token === "L") {
      out.push(token);
      coord = 0;
      continue;
    }
    const comma = token.endsWith(",");
    const raw = comma ? token.slice(0, -1) : token;
    const n = Number(raw);
    if (!Number.isFinite(n)) {
      out.push(token);
      continue;
    }
    const shifted = coord % 2 === 0 ? n + dx : n + dy;
    coord += 1;
    out.push(comma ? `${shifted},` : String(shifted));
  }
  return out.join(" ");
}

function fitBoundsToRoutes(
  nodes: readonly PositionedNode[],
  edges: readonly PositionedEdge[],
  columns: readonly LayerColumn[],
  bounds: TopologyBounds,
): { nodes: PositionedNode[]; edges: PositionedEdge[]; columns: LayerColumn[]; bounds: TopologyBounds } {
  let minX = 0;
  let minY = 0;
  let maxX = bounds.width;
  let maxY = bounds.height;
  for (const edge of edges) {
    for (const p of edge.samples) {
      minX = Math.min(minX, p.x - 4);
      minY = Math.min(minY, p.y - 4);
      maxX = Math.max(maxX, p.x + 4);
      maxY = Math.max(maxY, p.y + 4);
    }
    if (edge.edge.label || edge.edge.directNoTls) {
      minX = Math.min(minX, edge.labelX - LABEL_HALF_W);
      maxX = Math.max(maxX, edge.labelX + LABEL_HALF_W);
      minY = Math.min(minY, edge.labelY - LABEL_HALF_H);
      maxY = Math.max(maxY, edge.labelY + LABEL_HALF_H);
    }
  }
  const dx = minX < 0 ? -minX + 8 : 0;
  const dy = minY < 0 ? -minY + 8 : 0;
  const nextNodes = nodes.map((n) => ({
    ...n,
    x: n.x + dx,
    y: n.y + dy,
    cx: n.cx + dx,
    cy: n.cy + dy,
  }));
  const nextEdges = edges.map((e) => ({
    ...e,
    path: shiftPath(e.path, dx, dy),
    labelX: e.labelX + dx,
    labelY: e.labelY + dy,
    startX: e.startX + dx,
    startY: e.startY + dy,
    endX: e.endX + dx,
    endY: e.endY + dy,
    samples: e.samples.map((p) => ({ x: p.x + dx, y: p.y + dy })),
  }));
  return {
    nodes: nextNodes,
    edges: nextEdges,
    columns: columns.map((c) => ({ ...c, x: c.x + dx })),
    bounds: {
      width: maxX + dx + (minX < 0 ? 8 : 0),
      height: maxY + dy + (minY < 0 ? 8 : 0),
    },
  };
}
