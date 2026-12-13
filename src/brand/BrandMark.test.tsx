import { describe, expect, it } from "vitest";
import { renderWithProviders } from "../testing/render-with-providers";
import { BrandMark } from "./BrandMark";
import { renderIcon, renderWordmark } from "./engine";

describe("标志（Prism A）", () => {
  it("引擎按相位生成不同的帧：常驻动效不是静态图", () => {
    const a = renderIcon("dark", { uid: "t", size: 128, ph: 0, pulse: 0.1 });
    const b = renderIcon("dark", { uid: "t", size: 128, ph: 0.5, pulse: 0.6 });
    expect(a.startsWith("<svg")).toBe(true);
    expect(a).not.toBe(b);
    expect(renderWordmark("light", { uid: "w", w: 400, h: 120 })).toContain("viewBox=\"0 0 1200 360\"");
  });

  it("组件渲染 svg，给了名字时是带名字的图片", async () => {
    const { container, getByRole } = await renderWithProviders(<BrandMark variant="wordmark" size={30} label="aircreach" />);
    expect(getByRole("img", { name: "aircreach" })).toBeInTheDocument();
    expect(container.querySelector("[data-brand-mark] svg")).not.toBeNull();
  });
});
