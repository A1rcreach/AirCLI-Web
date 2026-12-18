import { useEffect, useRef } from "react";
import type { EChartsCoreOption, EChartsType } from "echarts/core";
import { echarts } from "./echarts";

interface EChartBoxProps {
  option: EChartsCoreOption;
  /** 同一 group 的多个图表将自动联动十字线与 tooltip */
  group?: string;
  className?: string;
  height?: number;
}

function canRenderCanvas(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext?.("2d"));
  } catch {
    return false;
  }
}

/** 响应式 Canvas ECharts 容器：自动监听 ResizeObserver 与连接分组联动。 */
export function EChartBox({ option, group, className, height = 220 }: EChartBoxProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<EChartsType | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || !canRenderCanvas()) return;
    const chart = echarts.init(el, undefined, { renderer: "canvas" });
    chartRef.current = chart;
    if (group) {
      chart.group = group;
      echarts.connect(group);
    }

    const observer = new ResizeObserver(() => {
      chart.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, [group]);

  useEffect(() => {
    chartRef.current?.setOption(option, { notMerge: false, lazyUpdate: true });
  }, [option]);

  return <div ref={hostRef} className={className} style={{ height, width: "100%" }} />;
}
