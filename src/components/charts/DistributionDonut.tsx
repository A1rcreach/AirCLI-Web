import { useMemo } from "react";
import type { EChartsCoreOption } from "echarts/core";
import { EChartBox } from "./EChartBox";
import { useChartTheme } from "./useChartTheme";

export interface DonutSlice {
  name: string;
  value: number;
  /** 已解析的主题颜色（由 useChartTheme 提供） */
  color: string;
}

/**
 * 分布环形图：按需 ECharts（Pie + Tooltip），hover 显示名称、数量与占比；
 * 中心文字由调用方以 HTML 叠放，保证跟随主题的文字颜色与字体。颜色全部来自 useChartTheme，切主题时随 option 重建重绘。
 */
export function DistributionDonut({ slices, height = 132, label, emptyColor }: { slices: readonly DonutSlice[]; height?: number; label: string; emptyColor?: string }) {
  const theme = useChartTheme();
  const option = useMemo<EChartsCoreOption>(() => {
    const visible = slices.filter((s) => s.value > 0);
    const data = visible.length
      ? visible.map((s) => ({ name: s.name, value: s.value, itemStyle: { color: s.color } }))
      : [{ name: label, value: 1, itemStyle: { color: emptyColor ?? theme.gridLine }, tooltip: { show: false } }];
    return {
      animationDuration: 400,
      tooltip: {
        trigger: "item",
        confine: true,
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text, fontSize: 12 },
        formatter: (p: { name: string; value: number; percent: number }) => p.name + "：" + p.value + "（" + Math.round(p.percent) + "%）",
      },
      series: [
        {
          type: "pie",
          radius: ["70%", "92%"],
          center: ["50%", "50%"],
          avoidLabelOverlap: false,
          label: { show: false },
          labelLine: { show: false },
          emphasis: { scale: true, scaleSize: 3 },
          itemStyle: { borderRadius: 3, borderColor: "transparent", borderWidth: 1.5 },
          data,
        },
      ],
    };
  }, [slices, theme, label, emptyColor]);
  return <EChartBox option={option} height={height} label={label} />;
}
