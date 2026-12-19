import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { BrandOrbitMark, BrandBootStage, BrandMark, BrandWordmark, OrbitalLoader, SparkSpinner } from "./index";

describe("AirCreach 品牌资产与三级加载器", () => {
  it("实用态 BrandMark 渲染扁平负空间星芒 A（切面 A + 拱下四角星，不含外部椭圆），并带星芒微呼吸", () => {
    const { container, getByRole } = render(<BrandMark variant="wordmark" size={24} label="AirCreach" />);
    expect(getByRole("img", { name: "AirCreach" })).toBeInTheDocument();
    expect(container.querySelector("[data-brand-wordmark] svg")).not.toBeNull();

    const icon = render(<BrandMark size={24} />);
    const svg = icon.container.querySelector("[data-brand-mark='icon'] svg");
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("viewBox")).toBe("15 4 100 100");
    expect(svg?.querySelector("ellipse")).toBeNull();
    expect(svg?.querySelector(".ac-brand-mark-star")).not.toBeNull();

    const mono = render(<BrandMark size={16} mono />);
    expect(mono.container.querySelector("[data-brand-mark='icon'] svg")).not.toBeNull();
  });

  it("展示态 BrandOrbitMark 与 BrandWordmark 独立可用且零 Provider 依赖", () => {
    const aurora = render(<BrandOrbitMark size={88} label="AirCreach Orbit" />);
    expect(aurora.getByRole("img", { name: "AirCreach Orbit" })).toBeInTheDocument();
    expect(aurora.container.innerHTML).toContain("var(--brand-ribbon-start)");
    expect(aurora.container.querySelector("ellipse")).not.toBeNull();

    const wordmark = render(<BrandWordmark size={20} label="AIRCREACH" />);
    expect(wordmark.getByRole("img", { name: "AIRCREACH" })).toBeInTheDocument();
  });

  it("三级品牌加载器（L1 BootStage / L2 OrbitalLoader / L3 SparkSpinner）支持 reduced 状态", () => {
    const boot = render(<BrandBootStage caption="正在连接控制服务" reduced />);
    expect(boot.container.querySelector("[data-brand-loader='boot']")).toHaveAttribute("data-state", "reduced");

    const orbital = render(<OrbitalLoader label="同步节点" />);
    expect(orbital.container.querySelector("[data-brand-loader='orbital']")).toHaveAttribute("data-state", "active");

    const spark = render(<SparkSpinner size={14} label="处理中" />);
    expect(spark.container.querySelector("[data-brand-loader='spark']")).not.toBeNull();
  });
});
