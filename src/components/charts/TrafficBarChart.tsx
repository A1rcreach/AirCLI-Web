import { useMemo } from "react";
import type { EChartsCoreOption } from "echarts/core";
import type { NodeTrafficMonthly } from "../../contract/contract";
import { EChartBox } from "./EChartBox";
import { useChartTheme } from "./useChartTheme";

function fmtGiB(bytes: number): string {
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
}

export function TrafficBarChart({
  items,
  labels,
  nodeNames,
  height = 240,
}: {
  items: readonly NodeTrafficMonthly[];
  labels: { rx: string; tx: string };
  nodeNames?: ReadonlyMap<string, string>;
  height?: number;
}) {
  const theme = useChartTheme();

  const option = useMemo<EChartsCoreOption>(
    () => ({
      grid: { top: 32, right: 16, bottom: 28, left: 64 },
      legend: {
        top: 2,
        right: 8,
        textStyle: { color: theme.textMuted, fontSize: 11 },
      },
      tooltip: {
        trigger: "axis",
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text, fontSize: 12 },
        valueFormatter: (v: unknown) => (typeof v === "number" ? fmtGiB(v) : String(v)),
      },
      xAxis: {
        type: "category",
        data: items.map((i) => nodeNames?.get(i.node_id) || i.node_id),
        axisLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: { color: theme.textMuted, fontSize: 11 },
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: { color: theme.textMuted, fontSize: 10, formatter: (v: number) => `${(v / (1024 * 1024 * 1024)).toFixed(0)}G` },
      },
      series: [
        {
          name: labels.rx,
          type: "bar",
          barMaxWidth: 22,
          itemStyle: { color: theme.success, borderRadius: [4, 4, 0, 0] },
          data: items.map((i) => i.rx_bytes),
        },
        {
          name: labels.tx,
          type: "bar",
          barMaxWidth: 22,
          itemStyle: { color: theme.accent, borderRadius: [4, 4, 0, 0] },
          data: items.map((i) => i.tx_bytes),
        },
      ],
    }),
    [items, nodeNames, theme, labels.rx, labels.tx],
  );

  return <EChartBox option={option} height={height} />;
}
