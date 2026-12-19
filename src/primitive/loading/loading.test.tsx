import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BRAND_LOADING_CONTEXTS,
  BrandLoader,
  HostCardSkeleton,
  HostGridSkeleton,
  KpiGridSkeleton,
  KpiTileSkeleton,
  ListSkeleton,
  SKELETON_LOADING_CONTEXTS,
  ServiceCardGridSkeleton,
  Skeleton,
  TableSkeleton,
  TelemetryChartGroupSkeleton,
  TelemetryChartSkeleton,
  resolveLoadingPresentation,
} from "./index";

afterEach(() => {
  vi.useRealTimers();
});

describe("resolveLoadingPresentation 选型规范", () => {
  it("全局启动、鉴权门控与未知目标整页路由一律选用 brand", () => {
    for (const ctx of BRAND_LOADING_CONTEXTS) {
      expect(resolveLoadingPresentation(ctx)).toBe("brand");
    }
  });

  it("所有可预测内容几何域一律选用 skeleton", () => {
    for (const ctx of SKELETON_LOADING_CONTEXTS) {
      expect(resolveLoadingPresentation(ctx)).toBe("skeleton");
    }
  });
});

describe("Skeleton 布局感知骨架原语", () => {
  it("基础 Skeleton 支持可访问性标签与减弱动效属性", () => {
    const { container, rerender } = render(<Skeleton className="h-6 w-32" />);
    const el = container.firstElementChild as HTMLElement;
    expect(el).toHaveAttribute("data-loading-primitive", "skeleton");
    expect(el).toHaveAttribute("data-state", "active");
    expect(el).toHaveAttribute("aria-hidden", "true");
    expect(el.getAttribute("role")).toBeNull();

    rerender(<Skeleton className="h-6 w-32" label="加载中" reduced />);
    const status = screen.getByRole("status", { name: "加载中" });
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("data-state", "reduced");
  });

  it("各 1:1 业务几何变体正确渲染结构、数量与 reduced 状态", () => {
    const hostGrid = render(<HostGridSkeleton count={3} label="加载主机" reduced />);
    expect(hostGrid.getByRole("status", { name: "加载主机" })).toHaveAttribute("data-skeleton-variant", "host-grid");
    expect(hostGrid.container.querySelectorAll("[data-skeleton-variant='host-card']")).toHaveLength(3);
    expect(hostGrid.container.querySelector("[data-skeleton-variant='host-card']")).toHaveAttribute("data-state", "reduced");

    const hostCard = render(<HostCardSkeleton />);
    expect(hostCard.container.querySelector("[data-skeleton-variant='host-card']")).toHaveAttribute("data-state", "active");

    const kpiGrid = render(<KpiGridSkeleton count={4} columns={4} label="加载指标" />);
    expect(kpiGrid.getByRole("status", { name: "加载指标" })).toHaveAttribute("data-skeleton-variant", "kpi-grid");
    expect(kpiGrid.container.querySelectorAll("[data-skeleton-variant='kpi-tile']")).toHaveLength(4);

    const kpiTile = render(<KpiTileSkeleton density="comfortable" reduced />);
    expect(kpiTile.container.querySelector("[data-skeleton-variant='kpi-tile']")).toHaveAttribute("data-state", "reduced");

    const charts = render(<TelemetryChartGroupSkeleton count={4} label="加载遥测" reduced />);
    expect(charts.getByRole("status", { name: "加载遥测" })).toHaveAttribute("data-skeleton-variant", "telemetry-chart-group");
    expect(charts.container.querySelectorAll("[data-skeleton-variant='telemetry-chart']")).toHaveLength(4);

    const singleChart = render(<TelemetryChartSkeleton height={180} />);
    expect(singleChart.container.querySelector("[data-skeleton-variant='telemetry-chart']")).not.toBeNull();

    const services = render(<ServiceCardGridSkeleton count={6} label="加载服务" />);
    expect(services.getByRole("status", { name: "加载服务" })).toHaveAttribute("data-skeleton-variant", "service-grid");

    const list = render(<ListSkeleton rows={5} label="加载列表" />);
    expect(list.getByRole("status", { name: "加载列表" })).toHaveAttribute("data-skeleton-variant", "list");

    const table = render(<TableSkeleton rows={6} columns={5} label="加载表格" reduced />);
    const tableEl = table.getByRole("status", { name: "加载表格" });
    expect(tableEl).toHaveAttribute("data-skeleton-variant", "table");
    expect(tableEl).toHaveAttribute("data-state", "reduced");
  });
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

  it("src/primitive/loading 运行时代码零硬编码色值（全部由主题令牌驱动）", () => {
    for (const file of ["BrandLoader.tsx", "Skeleton.tsx", "policy.ts"]) {
      const text = readFileSync(join(import.meta.dirname, file), "utf8");
      expect(/#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d/.test(text), `${file} 存在硬编码色值`).toBe(false);
    }
  });
});
