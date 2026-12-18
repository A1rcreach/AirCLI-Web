import { useEffect, useRef } from "react";
import type { EChartsCoreOption, EChartsType } from "echarts/core";
import { echarts } from "./echarts";

interface EChartBoxProps {
  option: EChartsCoreOption;
  /** 同一 group 的多个图表将自动联动十字线与 tooltip */
  group?: string;
  className?: string;
  height?: number;
  label?: string;
}

function canRenderCanvas(): boolean {
  if (typeof document === "undefined") return false;
  // jsdom 下默认未实现 Canvas 2D；直接跳过以避免 zrender 空指针与 stderr 警告
  if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext?.("2d"));
  } catch {
    return false;
  }
}

/** 响应式 Canvas ECharts 容器：自动监听 ResizeObserver 与连接分组联动。 */
export function EChartBox({ option, group, className, height = 220, label }: EChartBoxProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<EChartsType | null>(null);
  const supported = canRenderCanvas();

  useEffect(() => {
    if (!supported) return;
    const el = hostRef.current;
    if (!el) return;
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
  }, [group, supported]);

  useEffect(() => {
    if (!supported) return;
    chartRef.current?.setOption(option, { notMerge: false, lazyUpdate: true });
  }, [option, supported]);

  return (
    <div
      ref={hostRef}
      role={supported ? undefined : "img"}
      aria-label={supported ? undefined : label ?? "chart"}
      data-chart-box=""
      className={className}
      style={{ height, width: "100%" }}
    />
  );
}
