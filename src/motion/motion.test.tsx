import { describe, expect, it } from "vitest";
import { waitFor } from "@testing-library/react";
import { renderWithProviders } from "../testing/render-with-providers";
import { createTestSettingSource } from "../settings/testing";
import { SPRING_DRAWER, SPRING_GENTLE, SPRING_POPOVER, SPRING_SNAPPY, SPRING_STAGE, SPRINGS } from "../primitive/motion";
import { layoutPx } from "../layout/layout-size";

describe("弹簧物理预设", () => {
  it("每个预设都是带刚度、阻尼、质量的弹簧", () => {
    for (const s of [SPRING_SNAPPY, SPRING_GENTLE, SPRING_DRAWER, SPRING_POPOVER, SPRING_STAGE]) {
      expect(s).toMatchObject({ type: "spring" });
      const p = s as { stiffness: number; damping: number; mass: number };
      expect(p.stiffness).toBeGreaterThan(0);
      expect(p.damping).toBeGreaterThan(0);
      expect(p.mass).toBeGreaterThan(0);
    }
    expect(Object.keys(SPRINGS).sort()).toEqual(["drawer", "gentle", "popover", "snappy", "stage"]);
  });

  it("阻尼比处于克制区间：gentle 临界阻尼，其余不过冲或轻微回弹", () => {
    const zeta = (s: unknown) => {
      const p = s as { stiffness: number; damping: number; mass: number };
      return p.damping / (2 * Math.sqrt(p.stiffness * p.mass));
    };
    expect(zeta(SPRING_GENTLE)).toBeCloseTo(1, 1);
    for (const s of [SPRING_SNAPPY, SPRING_DRAWER, SPRING_STAGE]) {
      expect(zeta(s)).toBeGreaterThan(0.8);
      expect(zeta(s)).toBeLessThanOrEqual(1.05);
    }
    expect(zeta(SPRING_POPOVER)).toBeGreaterThan(0.7);
  });
});

describe("布局尺寸令牌解析", () => {
  it("读不到令牌时退回默认像素值", () => {
    expect(layoutPx("--layout-does-not-exist", 232)).toBe(232);
  });
});

describe("根外壳动效边界", () => {
  it("ui.motion=reduce 时在 <html> 标记 data-motion=reduce，CSS 微动随之停止", async () => {
    await renderWithProviders(<p>x</p>, { settingSource: createTestSettingSource({ values: { "ui.motion": "reduce" } }) });
    await waitFor(() => expect(document.documentElement.dataset.motion).toBe("reduce"));
  });

  it("ui.motion=system 时不标记", async () => {
    delete document.documentElement.dataset.motion;
    await renderWithProviders(<p>x</p>, { settingSource: createTestSettingSource({ values: { "ui.motion": "system" } }) });
    await waitFor(() => expect(document.documentElement.dataset.motion).toBeUndefined());
  });
});
