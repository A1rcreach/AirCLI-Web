import { GEO_MAP_VIEWBOX } from "./projection";

/**
 * 地理布局所需的地区只读投影（领域无关）。
 * 业务层 ResolvedHostMeta.region / RegionMeta 结构上可赋值过来，primitive 不反向依赖 node-scope。
 */
export interface GeoRegionRef {
  readonly key: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly lat: number;
  readonly lon: number;
}

export type WorldHostHealth = "online" | "warning" | "offline";

export interface WorldMapHost {
  readonly id: string;
  readonly name: string;
  readonly online: boolean;
  readonly health?: WorldHostHealth;
  readonly isHub?: boolean;
  readonly region?: string;
  readonly country?: string;
  readonly labels?: Readonly<Record<string, string>>;
  readonly cpuPercent?: number;
}

export interface RegionCluster {
  readonly region: GeoRegionRef;
  /** 原始地理投影坐标（Natural Earth 1000×480） */
  readonly geoX: number;
  readonly geoY: number;
  /** 经微距防重叠分离后的实际信标坐标 */
  readonly x: number;
  readonly y: number;
  readonly hosts: readonly WorldMapHost[];
  readonly onlineCount: number;
  readonly warningCount: number;
  readonly hasHub: boolean;
  readonly health: WorldHostHealth;
}

export interface TopologyArc {
  readonly id: string;
  readonly fromKey: string;
  readonly toKey: string;
  readonly d: string;
  readonly active: boolean;
  readonly warning: boolean;
}

export interface CalloutLabel {
  readonly regionKey: string;
  readonly text: string;
  readonly count: number;
  readonly health: WorldHostHealth;
  readonly hasHub: boolean;
  /** 锚点（信标圆心） */
  readonly anchorX: number;
  readonly anchorY: number;
  /** 引导线终点（胶囊近锚边缘） */
  readonly elbowX: number;
  readonly elbowY: number;
  /** 胶囊左上角与尺寸 */
  readonly boxX: number;
  readonly boxY: number;
  readonly width: number;
  readonly height: number;
  readonly textX: number;
  readonly textY: number;
  readonly hasLeader: boolean;
}

export interface ViewBoxRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface FocusViewBoxResult {
  readonly viewBox: ViewBoxRect;
  /** 是否确实相对全球视口进行了缩放（单洲/区域集群时为 true） */
  readonly isZoomed: boolean;
}

export const GLOBAL_VIEWBOX: ViewBoxRect = {
  x: 0,
  y: 0,
  w: GEO_MAP_VIEWBOX.width,
  h: GEO_MAP_VIEWBOX.height,
};

const ASPECT = GEO_MAP_VIEWBOX.width / GEO_MAP_VIEWBOX.height;

/**
 * 同国/邻近城市微距防重叠分离算法：
 * 在 1000×480 画布上，将距离小于 MIN_BEACON_DIST 的簇沿质心辐射方向优雅微调，
 * 确保东京/大阪/福冈等相邻节点在任意缩放倍率下都清晰独立。
 */
const MIN_BEACON_DIST = 18;

export function spreadCloseBeacons(
  raw: readonly Omit<RegionCluster, "x" | "y">[],
): RegionCluster[] {
  const pos = raw.map((c) => ({ x: c.geoX, y: c.geoY }));

  for (let iter = 0; iter < 14; iter += 1) {
    let moved = false;
    for (let i = 0; i < pos.length; i += 1) {
      for (let j = i + 1; j < pos.length; j += 1) {
        const a = pos[i];
        const b = pos[j];
        if (!a || !b) continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist < MIN_BEACON_DIST) {
          if (dist < 0.01) {
            dx = 1;
            dy = -0.35;
          }
          const push = (MIN_BEACON_DIST - dist) / 2 + 0.3;
          const nx = dx / (dist || 1);
          const ny = dy / (dist || 1);
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }

  return raw.map((c, idx) => {
    const p = pos[idx];
    const x = Math.max(24, Math.min(GEO_MAP_VIEWBOX.width - 24, Math.round((p?.x ?? c.geoX) * 10) / 10));
    const y = Math.max(24, Math.min(GEO_MAP_VIEWBOX.height - 24, Math.round((p?.y ?? c.geoY) * 10) / 10));
    return { ...c, x, y };
  });
}

/** 从 Hub 簇向其余地区绘制平滑二次贝塞尔星轨弧线 */
export function buildTopologyArcs(clusters: readonly RegionCluster[]): TopologyArc[] {
  if (clusters.length < 2) return [];
  const hubCluster =
    clusters.find((c) => c.hasHub) ??
    [...clusters].sort((a, b) => b.onlineCount - a.onlineCount || b.hosts.length - a.hosts.length)[0];
  if (!hubCluster) return [];

  const arcs: TopologyArc[] = [];
  for (const target of clusters) {
    if (target.region.key === hubCluster.region.key) continue;
    const dx = target.x - hubCluster.x;
    const dy = target.y - hubCluster.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) continue;
    const lift = Math.min(72, Math.max(14, dist * 0.24));
    const mx = (hubCluster.x + target.x) / 2;
    const my = Math.max(14, (hubCluster.y + target.y) / 2 - lift);
    arcs.push({
      id: `${hubCluster.region.key}->${target.region.key}`,
      fromKey: hubCluster.region.key,
      toKey: target.region.key,
      d: `M ${hubCluster.x} ${hubCluster.y} Q ${Math.round(mx * 10) / 10} ${Math.round(my * 10) / 10} ${target.x} ${target.y}`,
      active: hubCluster.onlineCount > 0 && target.onlineCount > 0,
      warning: target.health === "warning" || hubCluster.health === "warning",
    });
  }
  return arcs;
}

function computeSubsetBounds(subset: readonly RegionCluster[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of subset) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.y > maxY) maxY = c.y;
  }
  return { minX, maxX, minY, maxY, spanX: maxX - minX, spanY: maxY - minY };
}

function buildZoomedViewBox(
  subset: readonly RegionCluster[],
  maxWidthRatio: number,
): FocusViewBoxResult | null {
  if (subset.length === 0) return null;
  const { minX, maxX, minY, maxY, spanX, spanY } = computeSubsetBounds(subset);

  const padX = Math.max(96, spanX * 1.15);
  const padY = Math.max(58, spanY * 1.15);
  let w = Math.max(300, spanX + padX * 2);
  let h = Math.max(144, spanY + padY * 2);

  if (w / h > ASPECT) {
    h = w / ASPECT;
  } else {
    w = h * ASPECT;
  }

  if (w >= GLOBAL_VIEWBOX.w * maxWidthRatio) {
    return null;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  let x = cx - w / 2;
  let y = cy - h / 2;
  x = Math.max(0, Math.min(GLOBAL_VIEWBOX.w - w, x));
  y = Math.max(0, Math.min(GLOBAL_VIEWBOX.h - h, y));

  return {
    viewBox: {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      w: Math.round(w * 10) / 10,
      h: Math.round(h * 10) / 10,
    },
    isZoomed: true,
  };
}

function gatherRegionalNeighborhood(
  anchor: RegionCluster,
  clusters: readonly RegionCluster[],
  maxDx: number,
  maxDy: number,
): RegionCluster[] {
  const candidates = clusters
    .filter((c) => c.region.key !== anchor.region.key)
    .map((c) => ({ cluster: c, dx: Math.abs(c.x - anchor.x), dy: Math.abs(c.y - anchor.y) }))
    .filter((item) => item.dx <= maxDx && item.dy <= maxDy)
    .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy));

  const group: RegionCluster[] = [anchor];
  for (const { cluster } of candidates) {
    const nextGroup = [...group, cluster];
    const bounds = computeSubsetBounds(nextGroup);
    if (bounds.spanX <= 420 && bounds.spanY <= 200) {
      group.push(cluster);
    }
  }
  return group;
}

function selectPrimaryClusterAnchor(clusters: readonly RegionCluster[]): RegionCluster | undefined {
  const densityRadius = 220;
  const scoreFor = (target: RegionCluster) => {
    let neighborhoodHosts = 0;
    let neighborhoodCount = 0;
    for (const c of clusters) {
      if (Math.hypot(c.x - target.x, c.y - target.y) <= densityRadius) {
        neighborhoodHosts += c.hosts.length;
        neighborhoodCount += 1;
      }
    }
    return {
      hasHub: target.hasHub ? 1 : 0,
      neighborhoodHosts,
      neighborhoodCount,
      ownHosts: target.hosts.length,
      onlineCount: target.onlineCount,
      key: target.region.key,
    };
  };

  return [...clusters].sort((a, b) => {
    const sa = scoreFor(a);
    const sb = scoreFor(b);
    return (
      sb.hasHub - sa.hasHub ||
      sb.neighborhoodHosts - sa.neighborhoodHosts ||
      sb.neighborhoodCount - sa.neighborhoodCount ||
      sb.ownHosts - sa.ownHosts ||
      sb.onlineCount - sa.onlineCount ||
      sa.key.localeCompare(sb.key)
    );
  })[0];
}

/**
 * 智能计算主集群聚焦视口（纯算法，零 React/DOM）：
 * 1. 若传入 selectedRegion 且存在对应集群，优先聚焦该地区及其邻近关联节点；
 * 2. 若全部集群包络跨度在合理阈值内，聚焦全部集群；
 * 3. 若节点跨洋多洲分散（如东亚 + 欧美 + 悉尼），自动选取 Hub 所在大区或密度最高的主集群计算聚焦视口，
 *    保证只要存在节点就始终提供有意义的聚焦框（isZoomed: true）。
 */
export function computeFocusViewBox(
  clusters: readonly RegionCluster[],
  selectedRegion?: string | null,
): FocusViewBoxResult {
  if (clusters.length === 0) {
    return { viewBox: GLOBAL_VIEWBOX, isZoomed: false };
  }

  // 优先级 1：选中地区及其邻近关联节点
  if (selectedRegion) {
    const selected = clusters.find((c) => c.region.key === selectedRegion);
    if (selected) {
      const neighborhood = gatherRegionalNeighborhood(selected, clusters, 180, 95);
      const focused =
        buildZoomedViewBox(neighborhood, 0.84) ?? buildZoomedViewBox([selected], 0.95);
      if (focused) return focused;
    }
  }

  // 优先级 2：全部聚类跨度内聚时聚焦全节点
  const allBounds = computeSubsetBounds(clusters);
  if (allBounds.spanX <= 500 && allBounds.spanY <= 240) {
    const focusedAll = buildZoomedViewBox(clusters, 0.84);
    if (focusedAll) return focusedAll;
  }

  // 优先级 3：跨洋多洲分散时，聚焦 Hub 所在大区或节点密度最高的主集群
  const anchor = selectPrimaryClusterAnchor(clusters);
  if (!anchor) return { viewBox: GLOBAL_VIEWBOX, isZoomed: false };
  const primaryGroup = gatherRegionalNeighborhood(anchor, clusters, 210, 110);
  const focusedPrimary =
    buildZoomedViewBox(primaryGroup, 0.84) ?? buildZoomedViewBox([anchor], 0.95);
  return focusedPrimary ?? { viewBox: GLOBAL_VIEWBOX, isZoomed: false };
}

interface Box2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function boxesOverlap(a: Box2D, b: Box2D, gap: number): boolean {
  return !(
    a.x2 + gap <= b.x1 ||
    a.x1 - gap >= b.x2 ||
    a.y2 + gap <= b.y1 ||
    a.y1 - gap >= b.y2
  );
}

/**
 * 邻近城市标签零重叠引导线排布：
 * 围绕每个信标尝试 8 个候选方位，按视口比例缩放胶囊尺寸，避免胶囊彼此相撞或遮挡信标核心。
 */
export function placeCalloutLabels(
  clusters: readonly RegionCluster[],
  locale: "zh" | "en",
  viewBox: ViewBoxRect = GLOBAL_VIEWBOX,
): CalloutLabel[] {
  if (clusters.length === 0) return [];

  const scale = Math.max(0.36, Math.min(1, viewBox.w / GLOBAL_VIEWBOX.w));
  const pillH = Math.round(13.5 * scale * 10) / 10;
  const charW = 5.4 * scale;
  const padX = 8.5 * scale;
  const beaconClearance = 8.5 * scale;
  const gap = 3.5 * scale;

  const sorted = [...clusters].sort((a, b) => {
    if (a.hasHub !== b.hasHub) return a.hasHub ? -1 : 1;
    if (b.hosts.length !== a.hosts.length) return b.hosts.length - a.hosts.length;
    return a.y - b.y;
  });

  const placedBoxes: Box2D[] = [];
  const beaconBoxes: Box2D[] = clusters.map((c) => ({
    x1: c.x - beaconClearance,
    y1: c.y - beaconClearance,
    x2: c.x + beaconClearance,
    y2: c.y + beaconClearance,
  }));

  const out: CalloutLabel[] = [];

  for (const c of sorted) {
    const rawName = locale === "en" ? c.region.nameEn : c.region.nameZh;
    const text = c.hosts.length > 1 ? `${rawName} · ${c.hosts.length}` : rawName;
    const visualUnits = [...text].reduce((acc, ch) => acc + (ch.charCodeAt(0) > 255 ? 1.45 : 0.85), 0);
    const pillW = Math.round(Math.max(30 * scale, visualUnits * charW + padX * 2) * 10) / 10;

    const r1 = 15 * scale;
    const r2 = 25 * scale;
    const candidates: Array<{ dx: number; dy: number }> = [
      { dx: r1, dy: -pillH * 0.5 },
      { dx: r1 * 0.7, dy: -pillH - 9 * scale },
      { dx: r1 * 0.7, dy: 9 * scale },
      { dx: -pillW - r1, dy: -pillH * 0.5 },
      { dx: -pillW - r1 * 0.6, dy: 9 * scale },
      { dx: -pillW - r1 * 0.6, dy: -pillH - 9 * scale },
      { dx: r2, dy: -pillH - 13 * scale },
      { dx: -pillW - r2, dy: 13 * scale },
    ];

    let chosenBox: Box2D | null = null;
    const margin = 8 * scale;

    for (const cand of candidates) {
      let x1 = c.x + cand.dx;
      let y1 = c.y + cand.dy;
      x1 = Math.max(viewBox.x + margin, Math.min(viewBox.x + viewBox.w - margin - pillW, x1));
      y1 = Math.max(viewBox.y + margin, Math.min(viewBox.y + viewBox.h - margin - pillH, y1));
      const box: Box2D = { x1, y1, x2: x1 + pillW, y2: y1 + pillH };

      const hitsLabel = placedBoxes.some((b) => boxesOverlap(box, b, gap));
      const hitsBeacon = beaconBoxes.some((b) => boxesOverlap(box, b, 1.5 * scale));
      if (!hitsLabel && !hitsBeacon) {
        chosenBox = box;
        break;
      }
    }

    if (!chosenBox) {
      const x1 = Math.max(
        viewBox.x + margin,
        Math.min(viewBox.x + viewBox.w - margin - pillW, c.x + r2),
      );
      const y1 = Math.max(
        viewBox.y + margin,
        Math.min(viewBox.y + viewBox.h - margin - pillH, c.y - pillH / 2),
      );
      chosenBox = { x1, y1, x2: x1 + pillW, y2: y1 + pillH };
    }

    placedBoxes.push(chosenBox);

    const elbowX = Math.max(chosenBox.x1, Math.min(chosenBox.x2, c.x));
    const elbowY = Math.max(chosenBox.y1, Math.min(chosenBox.y2, c.y));
    const leaderLen = Math.hypot(elbowX - c.x, elbowY - c.y);

    out.push({
      regionKey: c.region.key,
      text,
      count: c.hosts.length,
      health: c.health,
      hasHub: c.hasHub,
      anchorX: c.x,
      anchorY: c.y,
      elbowX: Math.round(elbowX * 10) / 10,
      elbowY: Math.round(elbowY * 10) / 10,
      boxX: Math.round(chosenBox.x1 * 10) / 10,
      boxY: Math.round(chosenBox.y1 * 10) / 10,
      width: pillW,
      height: pillH,
      textX: Math.round((chosenBox.x1 + pillW / 2) * 10) / 10,
      textY: Math.round((chosenBox.y1 + pillH / 2) * 10) / 10,
      hasLeader: leaderLen > 5 * scale,
    });
  }

  return out;
}

export function formatViewBox(vb: ViewBoxRect): string {
  return `${vb.x.toFixed(1)} ${vb.y.toFixed(1)} ${vb.w.toFixed(1)} ${vb.h.toFixed(1)}`;
}

/** 将经纬度转换为 cobe 3D 地球仪朝向角（phi, theta，单位弧度） */
export function latLonToGlobeAngles(lat: number, lon: number): { readonly phi: number; readonly theta: number } {
  const rawPhi = Math.PI * 1.5 - (lon * Math.PI) / 180;
  const twoPi = Math.PI * 2;
  const phi = ((rawPhi % twoPi) + twoPi) % twoPi;
  const rawTheta = (lat * Math.PI) / 180;
  const theta = Math.max(-0.58, Math.min(0.58, rawTheta * 0.72));
  return { phi, theta };
}

/** 计算活跃集群（优先 Hub 所在地区）的默认 3D 地球仪聚焦角度 */
export function computeGlobeFocusAngles(
  clusters: readonly RegionCluster[],
): { readonly phi: number; readonly theta: number } {
  if (clusters.length === 0) {
    // 默认朝向东亚与西太平洋
    return latLonToGlobeAngles(35.68, 139.69);
  }
  const hub = clusters.find((c) => c.hasHub);
  if (hub) {
    return latLonToGlobeAngles(hub.region.lat, hub.region.lon);
  }
  const avgLat = clusters.reduce((s, c) => s + c.region.lat, 0) / clusters.length;
  const avgLon = clusters.reduce((s, c) => s + c.region.lon, 0) / clusters.length;
  return latLonToGlobeAngles(avgLat, avgLon);
}
