import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REGION_CODES } from "../../node-scope/host-meta";
import { RegionFlag } from "./RegionFlag";

const SPRITE_PATH = join(import.meta.dirname, "../../assets/flags.svg");

describe("RegionFlag & flags.svg 覆盖率与完整性守卫", () => {
  const sprite = readFileSync(SPRITE_PATH, "utf8");

  it("REGION_CATALOG 的全部唯一 ISO 地区码均存在对应 symbol，且零重复 ID / 零悬空引用", () => {
    const symbolIds = new Set([...sprite.matchAll(/<symbol\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]));
    for (const code of REGION_CODES) {
      expect(symbolIds.has(`flag-${code}`), `flags.svg 缺少地区码 ${code} 对应的 symbol`).toBe(true);
    }

    const allIds = [...sprite.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(allIds).size).toBe(allIds.length);
    const idSet = new Set(allIds);

    for (const m of sprite.matchAll(/url\(#([^)\s]+)\)/g)) {
      expect(idSet.has(m[1]), `flags.svg 存在悬空 url(#${m[1]}) 引用`).toBe(true);
    }
    for (const m of sprite.matchAll(/\bhref="#([^"]+)"/g)) {
      expect(idSet.has(m[1]), `flags.svg 存在悬空 href="#${m[1]}" 引用`).toBe(true);
    }
    expect(sprite).not.toContain("xlink:href");
    expect(sprite).not.toMatch(/<style\b/i);
  });

  it("已收录地区码渲染同源 SVG Sprite 引用与防融边描边；大小写不敏感", () => {
    const { container } = render(<RegionFlag code="jp" size="sm" />);
    const wrapper = container.querySelector('[data-region-flag="JP"]');
    expect(wrapper).not.toBeNull();
    expect(wrapper?.className).toContain("after:ring-fg/10");
    expect(wrapper?.querySelector("use")?.getAttribute("href")).toContain("#flag-JP");
  });

  it("未收录地区码优雅回退为单色 MapPin 图标，不渲染空 <use>", () => {
    const { container } = render(<RegionFlag code="ZZ" />);
    expect(container.querySelector("[data-region-flag]")).toBeNull();
    expect(container.querySelector("use")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});
