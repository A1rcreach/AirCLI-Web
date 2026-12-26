import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { BrandLoader } from "./BrandLoader";

afterEach(() => {
  vi.useRealTimers();
});

describe("BrandLoader 电影感品牌加载器", () => {
  it("具备完整可访问性属性（role=status、aria-live=polite）与减弱动效状态", () => {
    const { container } = render(
      <BrandLoader context="boot" size="stage" label="正在连接控制服务" reduced />,
    );
    const status = screen.getByRole("status", { name: "正在连接控制服务" });
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("data-loading-primitive", "brand");
    expect(status).toHaveAttribute("data-loading-context", "boot");
    expect(status).toHaveAttribute("data-state", "reduced");
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.innerHTML).toContain("var(--brand-ribbon-start)");
  });

  it("支持 delayMs 防闪现：延迟前保持无视觉节点，到时后呈现品牌 SVG", () => {
    vi.useFakeTimers();
    const { container } = render(
      <BrandLoader context="route-unknown" size="compact" delayMs={200} label="切换视图" />,
    );
    expect(screen.getByRole("status", { name: "切换视图" })).toBeInTheDocument();
    expect(container.querySelector("svg")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("BrandLoader 运行时代码零硬编码色值（全部由主题令牌驱动）", () => {
    const text = readFileSync(join(import.meta.dirname, "BrandLoader.tsx"), "utf8");
    expect(/#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d/.test(text)).toBe(false);
  });
});
