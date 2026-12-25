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

    const startX = from.x + from.width;
    const startY = from.cy;
    const endX = to.x;
    const endY = to.cy;
    const dx = Math.max(40, (endX - startX) * 0.46);

    // 若跨越中间层（如无证书站点直连服务），轻微上拱弧度避免压穿中间节点文字
    const fromLayerIdx = TOPOLOGY_LAYERS.indexOf(from.node.layer);
    const toLayerIdx = TOPOLOGY_LAYERS.indexOf(to.node.layer);
    const spansMultiple = Math.abs(toLayerIdx - fromLayerIdx) > 1;
    const archOffset = spansMultiple ? -Math.min(48, Math.max(24, Math.abs(endY - startY) * 0.25 + 26)) : 0;

    const c1x = startX + dx;
    const c1y = startY + archOffset;
    const c2x = endX - dx;
    const c2y = endY + archOffset;

    const path = `M ${startX} ${startY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${endX} ${endY}`;
    const labelX = (startX + endX) / 2;
    const labelY = (startY + endY) / 2 + archOffset * 0.75 - 6;

    positionedEdges.push({
      edge,
      path,
      labelX,
      labelY,
      startX,
      startY,
      endX,
      endY,
    });
  }

  return {
    nodes: positionedNodes,
    edges: positionedEdges,
    columns,
    bounds: { width: totalWidth, height: totalHeight },
  };
}
