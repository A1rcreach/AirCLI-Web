import { geoGraticule10, geoNaturalEarth1, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { resolveIsoAlpha2 } from "./iso-numeric";

/**
 * Natural Earth 自然地球投影标准画布坐标系（1000×480）：
 * - 全球全览模式下完整呈现优雅的椭球边缘与舒展大陆轮廓；
 * - 所有信标投影、经纬网与 50m 高精度国家路径共用同一个 d3-geo 投影实例，像素级严格对齐。
 */
export const GEO_MAP_VIEWBOX = {
  width: 1000,
  height: 420,
} as const;

const SPHERE_EXTENT: [[number, number], [number, number]] = [
  [12, 10],
  [GEO_MAP_VIEWBOX.width - 12, 504],
];

/** 共享 Natural Earth 自然地球投影器（同步可用，不依赖异步 TopoJSON 加载） */
const naturalEarthProjection = geoNaturalEarth1().fitExtent(SPHERE_EXTENT, { type: "Sphere" });
const naturalEarthPath = geoPath(naturalEarthProjection);

export interface GeoPoint {
  readonly x: number;
  readonly y: number;
}

/** 将经纬度（lat, lon）投影到 Natural Earth 1000×480 坐标系 */
export function projectNaturalEarth(lat: number, lon: number): GeoPoint {
  const clampedLon = Math.max(-180, Math.min(180, lon));
  const clampedLat = Math.max(-85, Math.min(85, lat));
  const projected = naturalEarthProjection([clampedLon, clampedLat]);
  if (!projected) {
    return { x: GEO_MAP_VIEWBOX.width / 2, y: GEO_MAP_VIEWBOX.height / 2 };
  }
  return {
    x: Math.round(projected[0] * 10) / 10,
    y: Math.round(projected[1] * 10) / 10,
  };
}

let cachedGraticulePath: string | null = null;
let cachedSpherePath: string | null = null;

/** 球面 10° 经纬参考网 SVG path（极克制的光学球面网格） */
export function getGraticulePath(): string {
  if (cachedGraticulePath === null) {
    cachedGraticulePath = naturalEarthPath(geoGraticule10()) ?? "";
  }
  return cachedGraticulePath;
}

/** Natural Earth 球面外轮廓 SVG path（用于海洋蒙版与外晕轮廓） */
export function getSpherePath(): string {
  if (cachedSpherePath === null) {
    cachedSpherePath = naturalEarthPath({ type: "Sphere" }) ?? "";
  }
  return cachedSpherePath;
}

export interface GeoCountryFeature {
  readonly uid: string;
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly d: string;
}

export interface WorldAtlas50mData {
  readonly countries: readonly GeoCountryFeature[];
  readonly graticulePath: string;
  readonly spherePath: string;
}

interface CountryProps {
  readonly name?: string;
}

type WorldCountriesTopology = Topology<{
  countries: GeometryCollection<CountryProps>;
}>;

function isWorldCountriesTopology(value: unknown): value is WorldCountriesTopology {
  if (typeof value !== "object" || value === null) return false;
  if (!("type" in value) || value.type !== "Topology") return false;
  if (!("objects" in value) || typeof value.objects !== "object" || value.objects === null) return false;
  return "countries" in value.objects;
}

let cachedAtlas50m: WorldAtlas50mData | null = null;
let inflightAtlas50m: Promise<WorldAtlas50mData> | null = null;

/** 同步读取已缓存的 50m 矢量数据（未加载完成时返回 null） */
export function getCachedWorldAtlas50m(): WorldAtlas50mData | null {
  return cachedAtlas50m;
}

/**
 * 异步懒加载 world-atlas/countries-50m.json（独立 async chunk，绝不进入首屏 entry JS）。
 * 自动过滤南极洲（ISO 010），保留全部 50m 高精度国家/地区轮廓并按 ISO Alpha-2 标注。
 */
export function loadWorldAtlas50m(): Promise<WorldAtlas50mData> {
  if (cachedAtlas50m) return Promise.resolve(cachedAtlas50m);
  if (inflightAtlas50m) return inflightAtlas50m;

  inflightAtlas50m = import("world-atlas/countries-50m.json").then((mod) => {
    const rawTopology: unknown = "default" in mod ? mod.default : mod;
    if (!isWorldCountriesTopology(rawTopology)) {
      throw new Error("world-atlas/countries-50m.json 拓扑结构无效");
    }
    const topology = rawTopology;
    const collection = feature(topology, topology.objects.countries);

    const countries: GeoCountryFeature[] = [];
    for (let i = 0; i < collection.features.length; i += 1) {
      const f = collection.features[i];
      if (!f) continue;
      const rawId = f.id !== undefined && f.id !== null ? String(f.id).padStart(3, "0") : "";
      // 过滤南极洲，使有人类栖息的大陆在画幅中更舒展均衡
      if (rawId === "010") continue;

      const geoFeature: GeoPermissibleObjects = f;
      const d = naturalEarthPath(geoFeature);
      if (!d) continue;

      const code = resolveIsoAlpha2(rawId);
      const name = typeof f.properties?.name === "string" ? f.properties.name : code || rawId;
      countries.push({
        uid: rawId ? `${rawId}-${i}` : `x-${i}`,
        id: rawId,
        code,
        name,
        d,
      });
    }

    const result: WorldAtlas50mData = {
      countries,
      graticulePath: getGraticulePath(),
      spherePath: getSpherePath(),
    };
    cachedAtlas50m = result;
    return result;
  });

  return inflightAtlas50m;
}
