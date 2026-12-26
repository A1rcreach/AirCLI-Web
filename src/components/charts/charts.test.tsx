import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "../../testing/render-with-providers";
import { EChartBox } from "./EChartBox";
import { MiniSparkline } from "./MiniSparkline";
import { TrafficBarChart } from "../../domain-ui/charts/TrafficBarChart";

describe("图表组件集合", () => {
  it("在无 Canvas 2D 的测试环境中以可访问占位容器安全渲染 EChartBox、MiniSparkline 与 TrafficBarChart", async () => {
    await renderWithProviders(
      <div>
        <EChartBox label="自定义趋势图" option={{ series: [] }} height={180} />
        <MiniSparkline values={[10, 25, 18, 42]} color="accent" />
        <TrafficBarChart
          items={[{ node_id: "edge-1", month: "2026-12", rx_bytes: 1024 ** 3, tx_bytes: 2 * 1024 ** 3, updated_at: 1_700_000_000 }]}
          labels={{ rx: "入站", tx: "出站" }}
        />
      </div>,
    );

    expect(screen.getByRole("img", { name: "自定义趋势图" })).toHaveStyle({ height: "180px" });
    expect(screen.getAllByRole("img")).toHaveLength(3);
  });
});
