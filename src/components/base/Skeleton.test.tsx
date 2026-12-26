import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { BRAND_LOADING_CONTEXTS, SKELETON_LOADING_CONTEXTS, resolveLoadingPresentation } from "../../primitive/loading/index";
import { HostCardSkeleton, HostGridSkeleton, KpiGridSkeleton, KpiTileSkeleton, ListSkeleton, ServiceCardGridSkeleton, Skeleton, TableSkeleton, TelemetryChartGroupSkeleton, TelemetryChartSkeleton } from "./Skeleton";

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

describe("src/primitive/loading 零硬编码色值守卫", () => {
  it("Skeleton.tsx 与 policy.ts 零硬编码色值", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    for (const file of ["Skeleton.tsx", "../../primitive/loading/policy.ts"]) {
      const text = readFileSync(join(import.meta.dirname, file), "utf8");
      expect(/#[0-9a-fA-F]{3,8}\b|\brgba?\(\s*\d/.test(text), `${file} 存在硬编码色值`).toBe(false);
    }
  });
});
