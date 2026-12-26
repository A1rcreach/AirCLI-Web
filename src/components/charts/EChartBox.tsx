import { useEffect, useRef } from "react";
import type { EChartsCoreOption, EChartsType } from "echarts/core";
import { echarts } from "./echarts";
import { useHydrationReady } from "../../runtime/perf";

interface EChartBoxProps {
  option: EChartsCoreOption;
  /** 同一 group 的多个图表将自动联动十字线与 tooltip */
  group?: string;
  className?: string;
  height?: number;
  label?: string;
}

let canvasSupportedCache: boolean | null = null;

function canRenderCanvas(): boolean {
  if (canvasSupportedCache !== null) return canvasSupportedCache;
  if (typeof document === "undefined") return false;
  // jsdom 下默认未实现 Canvas 2D；直接跳过以避免 zrender 空指针与 stderr 警告
  if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) {
    canvasSupportedCache = false;
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    canvasSupportedCache = Boolean(canvas.getContext?.("2d"));
    return canvasSupportedCache;
  } catch {
    canvasSupportedCache = false;
    return false;
  }
}

/** 响应式 Canvas ECharts 容器：带 rAF 节流的 ResizeObserver、分组联动与严格销毁释放。 */
export function EChartBox({ option, group, className, height = 220, label }: EChartBoxProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<EChartsType | null>(null);
  const supported = canRenderCanvas();
  const chartHydrated = useHydrationReady(2);

  useEffect(() => {
    if (!supported || !chartHydrated) return;
    const el = hostRef.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: "canvas" });
    chartRef.current = chart;
    if (group) {
      chart.group = group;
      echarts.connect(group);
    }

    let resizeRaf: number | null = null;
    const observer = new ResizeObserver(() => {
      if (resizeRaf !== null) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = null;
        if (!chart.isDisposed()) {
          chart.resize();
        }
      });
    });
    observer.observe(el);

    return () => {
      if (resizeRaf !== null) {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = null;
      }
      observer.disconnect();
      if (!chart.isDisposed()) {
        chart.dispose();
      }
      chartRef.current = null;
    };
  }, [group, supported, chartHydrated]);

  useEffect(() => {
    if (!supported || !chartHydrated) return;
    const chart = chartRef.current;
    if (chart && !chart.isDisposed()) {
      chart.setOption(option, { notMerge: false, lazyUpdate: true });
    }
  }, [option, supported, chartHydrated]);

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
