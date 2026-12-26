import { describe, expect, it } from "vitest";
import {
  GEO_MAP_VIEWBOX,
  GLOBAL_VIEWBOX,
  computeFocusViewBox,
  type RegionCluster,
  latLonToGlobeAngles,
  loadWorldAtlas50m,
  projectNaturalEarth,
  resolveIsoAlpha2,
} from "./index";

describe("primitive/geo", () => {
  it("将常见 ISO 数字代码精准映射为 Alpha-2 国家码", () => {
    expect(resolveIsoAlpha2("392")).toBe("JP");
    expect(resolveIsoAlpha2("156")).toBe("CN");
    expect(resolveIsoAlpha2("840")).toBe("US");
    expect(resolveIsoAlpha2("344")).toBe("HK");
    expect(resolveIsoAlpha2("158")).toBe("TW");
    expect(resolveIsoAlpha2("702")).toBe("SG");
    expect(resolveIsoAlpha2("276")).toBe("DE");
    expect(resolveIsoAlpha2("826")).toBe("GB");
    expect(resolveIsoAlpha2("036")).toBe("AU");
    expect(resolveIsoAlpha2(undefined)).toBe("");
  });

  it("Natural Earth 投影将全球主要城市稳定映射到 1000×480 画布内", () => {
    const tokyo = projectNaturalEarth(35.68, 139.69);
    const london = projectNaturalEarth(51.51, -0.13);
    const sydney = projectNaturalEarth(-33.87, 151.21);

    expect(tokyo.x).toBeGreaterThan(750);
    expect(tokyo.x).toBeLessThan(GEO_MAP_VIEWBOX.width);
    expect(london.x).toBeGreaterThan(450);
    expect(london.x).toBeLessThan(550);
    expect(sydney.y).toBeGreaterThan(tokyo.y);
    expect(sydney.y).toBeLessThan(GEO_MAP_VIEWBOX.height);
  });

  it("异步加载 world-atlas 50m 高精度国家轮廓并过滤南极洲", async () => {
    const atlas = await loadWorldAtlas50m();
    expect(atlas.countries.length).toBeGreaterThan(200);
    expect(atlas.countries.some((c) => c.id === "010")).toBe(false);
    expect(atlas.countries.some((c) => c.code === "JP" && c.d.length > 50)).toBe(true);
    expect(atlas.countries.some((c) => c.code === "CN" && c.d.length > 100)).toBe(true);
    expect(atlas.countries.some((c) => c.code === "US" && c.d.length > 100)).toBe(true);
    expect(atlas.graticulePath.length).toBeGreaterThan(50);
    expect(atlas.spherePath.length).toBeGreaterThan(20);
  });

  it("latLonToGlobeAngles 生成归一化 3D 球面聚焦角，空集群不缩放", () => {
    const tyo = latLonToGlobeAngles(35.68, 139.69);
    expect(tyo.phi).toBeGreaterThanOrEqual(0);
    expect(tyo.phi).toBeLessThan(Math.PI * 2);
    expect(tyo.theta).toBeGreaterThan(0);
    expect(tyo.theta).toBeLessThanOrEqual(0.58);

    const emptyFocus = computeFocusViewBox([]);
    expect(emptyFocus.isZoomed).toBe(false);
  });

  it("computeFocusViewBox 在跨洋多洲场景下自动聚焦 Hub 或最高密度主集群，且支持 selectedRegion 优先聚焦", () => {
    const makeCluster = (
      key: string,
      lat: number,
      lon: number,
      hostCount: number,
      hasHub = false,
    ): RegionCluster => {
      const pt = projectNaturalEarth(lat, lon);
      return {
        region: { key, nameZh: key, nameEn: key, lat, lon },
        geoX: pt.x,
        geoY: pt.y,
        x: pt.x,
        y: pt.y,
        hosts: Array.from({ length: hostCount }, (_, i) => ({
          id: `${key}-${i}`,
          name: `${key}-${i}`,
          online: true,
          isHub: hasHub && i === 0,
        })),
        onlineCount: hostCount,
        warningCount: 0,
        hasHub,
        health: "online",
      };
    };

    const transoceanic: RegionCluster[] = [
      makeCluster("jp-tokyo", 35.68, 139.69, 3, true),
      makeCluster("jp-osaka", 34.69, 135.5, 2, false),
      makeCluster("de-frankfurt", 50.11, 8.68, 1, false),
      makeCluster("us-newyork", 40.71, -74.0, 1, false),
      makeCluster("au-sydney", -33.87, 151.21, 1, false),
    ];

    // 跨洋分散：不再返回 isZoomed: false，而是聚焦 Hub 所在的东亚主集群
    const primaryFocus = computeFocusViewBox(transoceanic);
    expect(primaryFocus.isZoomed).toBe(true);
    expect(primaryFocus.viewBox.w).toBeLessThan(GLOBAL_VIEWBOX.w * 0.84);
    const tokyo = transoceanic[0];
    if (!tokyo) throw new Error('missing tokyo');
    expect(tokyo.x).toBeGreaterThanOrEqual(primaryFocus.viewBox.x);
    expect(tokyo.x).toBeLessThanOrEqual(primaryFocus.viewBox.x + primaryFocus.viewBox.w);

    // 传入 selectedRegion 时，优先聚焦选中地区（如悉尼）
    const sydneyFocus = computeFocusViewBox(transoceanic, "au-sydney");
    expect(sydneyFocus.isZoomed).toBe(true);
    const sydney = transoceanic[4];
    if (!sydney) throw new Error('missing sydney');
    expect(sydney.x).toBeGreaterThanOrEqual(sydneyFocus.viewBox.x);
    expect(sydney.x).toBeLessThanOrEqual(sydneyFocus.viewBox.x + sydneyFocus.viewBox.w);
    expect(sydney.y).toBeGreaterThanOrEqual(sydneyFocus.viewBox.y);
    expect(sydney.y).toBeLessThanOrEqual(sydneyFocus.viewBox.y + sydneyFocus.viewBox.h);
  });
});
