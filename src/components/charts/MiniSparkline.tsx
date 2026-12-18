import { useMemo } from "react";
import type { EChartsCoreOption } from "echarts/core";
import { EChartBox } from "./EChartBox";
import { useChartTheme } from "./useChartTheme";

export function MiniSparkline({ values, color = "accent", height = 38 }: { values: readonly number[]; color?: "accent" | "success" | "warning" | "info"; height?: number }) {
  const theme = useChartTheme();
  const stroke = theme[color];

  const option = useMemo<EChartsCoreOption>(
    () => ({
      animation: false,
      grid: { top: 4, right: 2, bottom: 2, left: 2 },
      xAxis: { type: "category", show: false, data: values.map((_, i) => i) },
      yAxis: { type: "value", show: false, min: 0 },
      tooltip: { show: false },
      series: [
        {
          type: "line",
          smooth: 0.3,
          showSymbol: false,
          data: values,
          lineStyle: { width: 1.5, color: stroke },
          areaStyle: { color: stroke, opacity: 0.14 },
        },
      ],
    }),
    [values, stroke],
  );

  return <EChartBox option={option} height={height} />;
}
