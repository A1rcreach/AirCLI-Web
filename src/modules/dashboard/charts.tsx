import { memo, useMemo } from "react";
import type { EChartsCoreOption } from "echarts/core";
import { EChartBox, useChartTheme } from "../../components/charts";
import type { ExpiryTier } from "../certificates/public";
import type { DashboardWindowMinutes } from "./layout-prefs";

import { fmtBytesRate, fmtTelemetryTime, type AggregatedTelemetryPoint } from "./model";

interface ResourceTimelineChartProps {
  points: readonly AggregatedTelemetryPoint[];
  windowMinutes: DashboardWindowMinutes;
  group: string;
  labels: {
    cpu: string;
    memory: string;
    disk: string;
    threshold: string;
  };
}

/** CPU / 内存 / 磁盘使用率多线面积图，支持跨图十字准星联动与 5 套主题语义色实时响应。 */
export const ResourceTimelineChart = memo(function ResourceTimelineChart({ points, windowMinutes, group, labels }: ResourceTimelineChartProps) {
  const theme = useChartTheme();
  const times = useMemo(() => points.map((p) => fmtTelemetryTime(p.ts, windowMinutes)), [points, windowMinutes]);

  const option = useMemo<EChartsCoreOption>(
    () => ({
      grid: { top: 32, right: 16, bottom: 26, left: 46 },
      legend: {
        top: 2,
        right: 8,
        textStyle: { color: theme.textMuted, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 6,
      },
      tooltip: {
        trigger: "axis",
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text, fontSize: 12 },
        axisPointer: { type: "cross", lineStyle: { color: theme.accent, opacity: 0.45 }, crossStyle: { color: theme.gridLine } },
        valueFormatter: (val: unknown) => `${val}%`,
      },
      xAxis: {
        type: "category",
        data: times,
        boundaryGap: false,
        axisLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: { color: theme.textMuted, fontSize: 10 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: { color: theme.textMuted, fontSize: 10, formatter: "{value}%" },
      },
      series: [
        {
          name: labels.cpu,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          data: points.map((p) => Number(p.cpuPercent.toFixed(1))),
          lineStyle: { width: 2, color: theme.accent },
          itemStyle: { color: theme.accent },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: theme.accentSoft },
                { offset: 1, color: "transparent" },
              ],
            },
          },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: theme.danger, type: "dashed", opacity: 0.55 },
            label: { formatter: labels.threshold, color: theme.danger, fontSize: 10, position: "insideEndTop" },
            data: [{ yAxis: 95 }],
          },
        },
        {
          name: labels.memory,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          data: points.map((p) => Number(p.memPercent.toFixed(1))),
          lineStyle: { width: 2, color: theme.info },
          itemStyle: { color: theme.info },
          areaStyle: { color: theme.info, opacity: 0.08 },
        },
        {
          name: labels.disk,
          type: "line",
          smooth: 0.2,
          showSymbol: false,
          data: points.map((p) => Number(p.diskPercent.toFixed(1))),
          lineStyle: { width: 1.5, type: "dashed", color: theme.warm },
          itemStyle: { color: theme.warm },
        },
      ],
    }),
    [points, times, theme, labels.cpu, labels.memory, labels.disk, labels.threshold],
  );

  return <EChartBox option={option} group={group} height={220} label={labels.cpu} />;
});

interface NetworkThroughputChartProps {
  points: readonly AggregatedTelemetryPoint[];
  windowMinutes: DashboardWindowMinutes;
  group: string;
  labels: {
    network: string;
    rx: string;
    tx: string;
  };
}

/** 网络双向吞吐（RX / TX）面积折线图，与资源使用率图共享十字准星。 */
export const NetworkThroughputChart = memo(function NetworkThroughputChart({ points, windowMinutes, group, labels }: NetworkThroughputChartProps) {
  const theme = useChartTheme();
  const times = useMemo(() => points.map((p) => fmtTelemetryTime(p.ts, windowMinutes)), [points, windowMinutes]);

  const option = useMemo<EChartsCoreOption>(
    () => ({
      grid: { top: 32, right: 16, bottom: 26, left: 64 },
      legend: {
        top: 2,
        right: 8,
        textStyle: { color: theme.textMuted, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 6,
      },
      tooltip: {
        trigger: "axis",
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text, fontSize: 12 },
        axisPointer: { type: "cross", lineStyle: { color: theme.accent, opacity: 0.45 }, crossStyle: { color: theme.gridLine } },
        valueFormatter: (val: unknown) => (typeof val === "number" ? fmtBytesRate(val) : String(val)),
      },
      xAxis: {
        type: "category",
        data: times,
        boundaryGap: false,
        axisLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: { color: theme.textMuted, fontSize: 10 },
      },
      yAxis: {
        type: "value",
        min: 0,
        splitLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: { color: theme.textMuted, fontSize: 10, formatter: (v: number) => fmtBytesRate(v) },
      },
      series: [
        {
          name: labels.rx,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          data: points.map((p) => Math.round(p.rxBps)),
          lineStyle: { width: 2, color: theme.success },
          itemStyle: { color: theme.success },
          areaStyle: { color: theme.success, opacity: 0.14 },
        },
        {
          name: labels.tx,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          data: points.map((p) => Math.round(p.txBps)),
          lineStyle: { width: 2, color: theme.warning },
          itemStyle: { color: theme.warning },
          areaStyle: { color: theme.warning, opacity: 0.12 },
        },
      ],
    }),
    [points, times, theme, labels.rx, labels.tx],
  );

  return <EChartBox option={option} group={group} height={220} label={labels.network} />;
});

export interface CertExpiryItem {
  name: string;
  daysLeft: number;
  tier: ExpiryTier;
}

interface CertExpiryTimelineChartProps {
  items: readonly CertExpiryItem[];
  daysUnit: string;
  label: string;
}

/** 证书剩余有效天数横向分布条图：按紧迫度着色，支持 hover 查看精确剩余天数。 */
export const CertExpiryTimelineChart = memo(function CertExpiryTimelineChart({ items, daysUnit, label }: CertExpiryTimelineChartProps) {
  const theme = useChartTheme();
  const top = useMemo(() => [...items].sort((a, b) => a.daysLeft - b.daysLeft).slice(0, 8), [items]);

  const option = useMemo<EChartsCoreOption>(() => {
    const colorOf = (tier: CertExpiryItem["tier"]) => {
      if (tier === "expired" || tier === "d7") return theme.danger;
      if (tier === "d14" || tier === "d30") return theme.warning;
      return theme.success;
    };
    return {
      grid: { top: 10, right: 44, bottom: 20, left: 100 },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text, fontSize: 12 },
        valueFormatter: (val: unknown) => `${val} ${daysUnit}`,
      },
      xAxis: {
        type: "value",
        min: 0,
        splitLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: { color: theme.textMuted, fontSize: 10, formatter: (v: number) => `${v}${daysUnit}` },
      },
      yAxis: {
        type: "category",
        inverse: true,
        data: top.map((i) => i.name),
        axisLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: {
          color: theme.text,
          fontSize: 11,
          width: 90,
          overflow: "truncate",
        },
      },
      series: [
        {
          name: label,
          type: "bar",
          barMaxWidth: 14,
          data: top.map((i) => ({
            value: Math.max(0, i.daysLeft),
            itemStyle: {
              color: colorOf(i.tier),
              borderRadius: [0, 4, 4, 0],
            },
          })),
          label: {
            show: true,
            position: "right",
            color: theme.textMuted,
            fontSize: 10,
            formatter: (p: { value?: unknown }) => `${String(p.value ?? 0)}${daysUnit}`,
          },
        },
      ],
    };
  }, [top, theme, daysUnit, label]);

  const height = Math.max(140, top.length * 26 + 34);
  return <EChartBox option={option} height={height} label={label} />;
});
