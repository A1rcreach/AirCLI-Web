import { resolveRegionMeta, type RegionMeta } from "../../node-scope/host-meta";
import {
  GEO_MAP_VIEWBOX,
  buildTopologyArcs,
  computeFocusViewBox,
  projectNaturalEarth,
  spreadCloseBeacons,
  type FocusViewBoxResult,
  type RegionCluster,
  type TopologyArc,
  type WorldHostHealth,
  type WorldMapHost,
} from "../../primitive/geo";

export type WorldMapMode = "2d" | "3d";

export interface WorldTopologyModel {
  readonly clusters: readonly RegionCluster[];
  readonly litCountries: ReadonlySet<string>;
  readonly arcs: readonly TopologyArc[];
  readonly onlineTotal: number;
  readonly glowCenter: { readonly cx: string; readonly cy: string };
  readonly focusResult: FocusViewBoxResult;
}

export function hostHealth(h: WorldMapHost): WorldHostHealth {
  if (h.health) return h.health;
  return h.online ? "online" : "offline";
}

export function isHubHost(h: WorldMapHost): boolean {
  if (h.isHub) return true;
  if (h.labels?.role?.toLowerCase() === "hub") return true;
  return /\bhub\b|[-_]hub$/i.test(h.name);
}

export function beaconColorVar(health: WorldHostHealth): string {
  if (health === "warning") return "var(--map-beacon-warning)";
  if (health === "offline") return "var(--map-beacon-offline)";
  return "var(--map-beacon-online)";
}

export function healthDotClass(health: WorldHostHealth): string {
  if (health === "warning") return "bg-state-warning";
  if (health === "offline") return "bg-fg-tertiary";
  return "bg-state-success";
}

/** 将主机清单聚合并投影为 Natural Earth 50m 拓扑模型（地区集群、点亮国家、星轨弧线、视觉重心与聚焦视口）。 */
export function buildWorldTopologyModel(hosts: readonly WorldMapHost[]): WorldTopologyModel {
  const byRegion = new Map<string, { region: RegionMeta; hosts: WorldMapHost[] }>();
  const activeCountries = new Set<string>();
  let onlineSum = 0;

  for (const h of hosts) {
    if (h.online) onlineSum += 1;
    const meta = resolveRegionMeta({
      region: h.region,
      country: h.country,
      labels: h.labels,
      name: h.name,
    });
    if (!meta) continue;
    if (meta.code) activeCountries.add(meta.code);
    const bucket = byRegion.get(meta.key);
    if (bucket) {
      bucket.hosts.push(h);
    } else {
      byRegion.set(meta.key, { region: meta, hosts: [h] });
    }
  }

  const rawList: Array<Omit<RegionCluster, "x" | "y">> = [];
  for (const { region, hosts: bucketHosts } of byRegion.values()) {
    const pt = projectNaturalEarth(region.lat, region.lon);
    let onlineCount = 0;
    let warningCount = 0;
    let hasHub = false;
    for (const h of bucketHosts) {
      const hh = hostHealth(h);
      if (h.online) onlineCount += 1;
      if (hh === "warning") warningCount += 1;
      if (isHubHost(h)) hasHub = true;
    }
    const health: WorldHostHealth =
      warningCount > 0 ? "warning" : onlineCount > 0 ? "online" : "offline";

    rawList.push({
      region,
      geoX: pt.x,
      geoY: pt.y,
      hosts: bucketHosts,
      onlineCount,
      warningCount,
      hasHub,
      health,
    });
  }

  const spread = spreadCloseBeacons(rawList);
  const topoArcs = buildTopologyArcs(spread);
  const focus = computeFocusViewBox(spread);

  let gx = 56;
  let gy = 44;
  if (spread.length > 0) {
    const avgX = spread.reduce((s, c) => s + c.x, 0) / spread.length;
    const avgY = spread.reduce((s, c) => s + c.y, 0) / spread.length;
    gx = Math.round((avgX / GEO_MAP_VIEWBOX.width) * 100);
    gy = Math.round((avgY / GEO_MAP_VIEWBOX.height) * 100);
  }

  return {
    clusters: spread,
    litCountries: activeCountries,
    arcs: topoArcs,
    onlineTotal: onlineSum,
    glowCenter: { cx: `${gx}%`, cy: `${gy}%` },
    focusResult: focus,
  };
}
