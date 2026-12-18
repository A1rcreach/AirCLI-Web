import { useMemo } from "react";
import type { EChartsCoreOption } from "echarts/core";
import { EChartBox } from "./EChartBox";
import { useChartTheme } from "./useChartTheme";

export interface StorageSlice {
  name: string;
  value: number;
}

function fmtSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
}

export function StorageDonutChart({ slices, height = 220 }: { slices: readonly StorageSlice[]; height?: number }) {
  const theme = useChartTheme();

  const option = useMemo<EChartsCoreOption>(() => {
    const colors = [theme.accent, theme.info, theme.dawn, theme.success];
    return {
      tooltip: {
        trigger: "item",
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text, fontSize: 12 },
        valueFormatter: (v: unknown) => (typeof v === "number" ? fmtSize(v) : String(v)),
      },
      legend: {
        bottom: 0,
        textStyle: { color: theme.textMuted, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 6,
      },
      series: [
        {
          type: "pie",
          radius: ["54%", "78%"],
          center: ["50%", "44%"],
          itemStyle: { borderRadius: 4, borderColor: "transparent", borderWidth: 2 },
          label: { show: false },
          data: slices.map((s, idx) => ({
            name: s.name,
            value: s.value,
            itemStyle: { color: colors[idx % colors.length] },
          })),
        },
      ],
    };
  }, [slices, theme]);

  return <EChartBox option={option} height={height} />;
}
