import { useId, useMemo, type ReactNode } from "react";
import * as m from "motion/react-m";
import type { EChartsCoreOption } from "echarts/core";
import type { TelemetrySeriesPoint } from "../../contract/contract";
import { SPRING_STAGE } from "../../motion";
import { MetricIcon, type MetricIconKind } from "../visual";
import { EChartBox } from "./EChartBox";
import { useChartTheme } from "./useChartTheme";

function fmtTime(tsSec: number, longSpan: boolean, showSec: boolean): string {
  const d = new Date(tsSec * 1000);
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  if (longSpan) return mo + "-" + dd + " " + hh + ":" + mm;
  if (!showSec) return hh + ":" + mm;
  const ss = String(d.getSeconds()).padStart(2, "0");
  return hh + ":" + mm + ":" + ss;
}

function fmtBytesRate(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps)) return "—";
  if (bps <= 0) return "0 B/s";
  if (bps < 1024) return bps.toFixed(0) + " B/s";
  if (bps < 1024 * 1024) return (bps / 1024).toFixed(1) + " KB/s";
  if (bps < 1024 * 1024 * 1024) return (bps / (1024 * 1024)).toFixed(2) + " MB/s";
  return (bps / (1024 * 1024 * 1024)).toFixed(2) + " GB/s";
}

function fmtGiB(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return "—";
  if (bytes <= 0) return "0 GiB";
  const gib = bytes / (1024 * 1024 * 1024);
  return (gib >= 100 ? gib.toFixed(0) : gib.toFixed(1)) + " GiB";
}

function pctOrNull(used?: number, total?: number): number | null {
  if (used === undefined || total === undefined || !Number.isFinite(used) || !Number.isFinite(total) || total <= 0) {
    return null;
  }
  return Number(Math.max(0, Math.min(100, (used / total) * 100)).toFixed(1));
}

function roundOrNull(v?: number, digits = 1): number | null {
  if (v === undefined || !Number.isFinite(v)) return null;
  return Number(v.toFixed(digits));
}

export interface TelemetryChartGroupProps {
  points: readonly TelemetrySeriesPoint[];
  resolution?: "raw" | "1m" | "10m";
  labels: {
    cpu: string;
    memory: string;
    disk: string;
    network: string;
    rx: string;
    tx: string;
    threshold: string;
    peak?: string;
  };
}

/**
 * Sentinel 宿主机多图联动遥测面板：
 * 严格区分缺失（null 断线）与 0；历史聚合窗口（1m / 10m）叠加克制虚线峰值包络（max）。
 */
export function TelemetryChartGroup({ points, resolution = "raw", labels }: TelemetryChartGroupProps) {
  const theme = useChartTheme();
  const groupId = "telemetry-" + useId();
  const showPeak = resolution !== "raw";
  const peakSuffix = labels.peak ?? "max";

  const longSpan = useMemo(() => {
    if (points.length < 2) return resolution === "10m";
    const first = points[0];
    const last = points[points.length - 1];
    if (!first || !last) return resolution === "10m";
    return last.ts - first.ts > 86_400;
  }, [points, resolution]);

  const times = useMemo(
    () => points.map((s) => fmtTime(s.ts, longSpan, resolution === "raw")),
    [points, longSpan, resolution],
  );
  const latest = points.length > 0 ? points[points.length - 1] : undefined;

  const baseAxis = useMemo(
    () => ({
      grid: { top: 24, right: 16, bottom: 26, left: 48 },
      tooltip: {
        trigger: "axis" as const,
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text, fontSize: 12 },
        axisPointer: { type: "line" as const, lineStyle: { color: theme.accent, opacity: 0.45 } },
      },
      xAxis: {
        type: "category" as const,
        data: times,
        boundaryGap: false,
        axisLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: { color: theme.textMuted, fontSize: 10 },
      },
    }),
    [theme, times],
  );

  const cpuOption = useMemo<EChartsCoreOption>(
    () => ({
      ...baseAxis,
      yAxis: {
        type: "value",
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: { color: theme.textMuted, fontSize: 10, formatter: "{value}%" },
      },
      tooltip: {
        ...baseAxis.tooltip,
        valueFormatter: (val: unknown) => (typeof val === "number" ? val.toFixed(1) + "%" : "—"),
      },
      series: [
        {
          name: labels.cpu,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          connectNulls: false,
          data: points.map((s) => roundOrNull(s.cpu_avg)),
          lineStyle: { width: 2, color: theme.accent },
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
            lineStyle: { color: theme.danger, type: "dashed", opacity: 0.6 },
            label: { formatter: labels.threshold, color: theme.danger, fontSize: 10, position: "insideEndTop" },
            data: [{ yAxis: 95 }],
          },
        },
        ...(showPeak
          ? [
              {
                name: labels.cpu + " (" + peakSuffix + ")",
                type: "line",
                smooth: 0.25,
                showSymbol: false,
                connectNulls: false,
                data: points.map((s) => roundOrNull(s.cpu_max)),
                lineStyle: { width: 1.25, type: "dashed" as const, color: theme.accent, opacity: 0.5 },
              },
            ]
          : []),
      ],
    }),
    [baseAxis, points, showPeak, peakSuffix, theme, labels.cpu, labels.threshold],
  );

  const memOption = useMemo<EChartsCoreOption>(
    () => ({
      ...baseAxis,
      yAxis: {
        type: "value",
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: { color: theme.textMuted, fontSize: 10, formatter: "{value}%" },
      },
      tooltip: {
        ...baseAxis.tooltip,
        valueFormatter: (val: unknown) => (typeof val === "number" ? val.toFixed(1) + "%" : "—"),
      },
      series: [
        {
          name: labels.memory,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          connectNulls: false,
          data: points.map((s) => pctOrNull(s.mem_used_avg, s.mem_total)),
          lineStyle: { width: 2, color: theme.info },
          areaStyle: { color: theme.info, opacity: 0.14 },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: theme.warning, type: "dashed", opacity: 0.55 },
            label: { formatter: labels.threshold, color: theme.warning, fontSize: 10, position: "insideEndTop" },
            data: [{ yAxis: 95 }],
          },
        },
        ...(showPeak
          ? [
              {
                name: labels.memory + " (" + peakSuffix + ")",
                type: "line",
                smooth: 0.25,
                showSymbol: false,
                connectNulls: false,
                data: points.map((s) => pctOrNull(s.mem_used_max, s.mem_total)),
                lineStyle: { width: 1.25, type: "dashed" as const, color: theme.info, opacity: 0.5 },
              },
            ]
          : []),
      ],
    }),
    [baseAxis, points, showPeak, peakSuffix, theme, labels.memory, labels.threshold],
  );

  const diskOption = useMemo<EChartsCoreOption>(
    () => ({
      ...baseAxis,
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: {
          color: theme.textMuted,
          fontSize: 10,
          formatter: (v: number) => (v / (1024 * 1024 * 1024)).toFixed(0) + "G",
        },
      },
      tooltip: {
        ...baseAxis.tooltip,
        valueFormatter: (val: unknown) => (typeof val === "number" ? fmtGiB(val) : "—"),
      },
      series: [
        {
          name: labels.disk,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          connectNulls: false,
          data: points.map((s) => (s.disk_used_max !== undefined ? s.disk_used_max : null)),
          lineStyle: { width: 2, color: theme.warning },
          areaStyle: { color: theme.warning, opacity: 0.14 },
        },
      ],
    }),
    [baseAxis, points, theme, labels.disk],
  );

  const netOption = useMemo<EChartsCoreOption>(
    () => ({
      ...baseAxis,
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: {
          color: theme.textMuted,
          fontSize: 10,
          formatter: (v: number) => fmtBytesRate(v),
        },
      },
      tooltip: {
        ...baseAxis.tooltip,
        valueFormatter: (val: unknown) => (typeof val === "number" ? fmtBytesRate(val) : "—"),
      },
      series: [
        {
          name: labels.rx,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          connectNulls: false,
          data: points.map((s) => (s.net_rx_bps_avg !== undefined ? s.net_rx_bps_avg : null)),
          lineStyle: { width: 2, color: theme.success },
          areaStyle: { color: theme.success, opacity: 0.12 },
        },
        {
          name: labels.tx,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          connectNulls: false,
          data: points.map((s) => (s.net_tx_bps_avg !== undefined ? s.net_tx_bps_avg : null)),
          lineStyle: { width: 2, color: theme.accent },
          areaStyle: { color: theme.accent, opacity: 0.1 },
        },
        ...(showPeak
          ? [
              {
                name: labels.rx + " (" + peakSuffix + ")",
                type: "line",
                smooth: 0.25,
                showSymbol: false,
                connectNulls: false,
                data: points.map((s) => (s.net_rx_bps_max !== undefined ? s.net_rx_bps_max : null)),
                lineStyle: { width: 1.1, type: "dashed" as const, color: theme.success, opacity: 0.45 },
              },
              {
                name: labels.tx + " (" + peakSuffix + ")",
                type: "line",
                smooth: 0.25,
                showSymbol: false,
                connectNulls: false,
                data: points.map((s) => (s.net_tx_bps_max !== undefined ? s.net_tx_bps_max : null)),
                lineStyle: { width: 1.1, type: "dashed" as const, color: theme.accent, opacity: 0.45 },
              },
            ]
          : []),
      ],
    }),
    [baseAxis, points, showPeak, peakSuffix, theme, labels.rx, labels.tx],
  );

  const cpuNow = latest?.cpu_avg !== undefined ? latest.cpu_avg.toFixed(1) + "%" : "—";
  const memPct = latest ? pctOrNull(latest.mem_used_avg, latest.mem_total) : null;
  const memNow = memPct !== null ? memPct.toFixed(1) + "%" : "—";
  const diskNow = latest?.disk_used_max !== undefined ? fmtGiB(latest.disk_used_max) : "—";
  const netNow =
    latest && (latest.net_rx_bps_avg !== undefined || latest.net_tx_bps_avg !== undefined)
      ? "↓ " + fmtBytesRate(latest.net_rx_bps_avg) + " · ↑ " + fmtBytesRate(latest.net_tx_bps_avg)
      : "—";

  return (
    <div className="grid grid-cols-1 gap-4 compact:grid-cols-2">
      <ChartCard kind="cpu" title={labels.cpu} current={cpuNow} index={0}>
        <EChartBox option={cpuOption} group={groupId} height={188} />
      </ChartCard>
      <ChartCard kind="memory" title={labels.memory} current={memNow} index={1}>
        <EChartBox option={memOption} group={groupId} height={188} />
      </ChartCard>
      <ChartCard kind="network" title={labels.network} current={netNow} index={2}>
        <EChartBox option={netOption} group={groupId} height={188} />
      </ChartCard>
      <ChartCard kind="disk" title={labels.disk} current={diskNow} index={3}>
        <EChartBox option={diskOption} group={groupId} height={188} />
      </ChartCard>
    </div>
  );
}

function ChartCard({
  kind,
  title,
  current,
  index,
  children,
}: {
  kind: MetricIconKind;
  title: string;
  current: string;
  index: number;
  children: ReactNode;
}) {
  return (
    <m.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...SPRING_STAGE, delay: index * 0.04 }}
      className="ac-chart-card rounded-xl p-3.5"
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
        <div className="flex min-w-0 items-center gap-2">
          <MetricIcon kind={kind} size="xs" />
          <span className="truncate text-xs font-medium tracking-wide text-fg-secondary">{title}</span>
        </div>
        <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-fg">{current}</span>
      </div>
      {children}
    </m.div>
  );
}
