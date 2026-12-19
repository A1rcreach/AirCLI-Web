import { describe, expect, it } from "vitest";
import {
  GEO_MAP_VIEWBOX,
  computeFocusViewBox,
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
});
