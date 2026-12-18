import { useId, useMemo } from "react";
import type { EChartsCoreOption } from "echarts/core";
import type { NodeTelemetrySample } from "../../contract/contract";
import { EChartBox } from "./EChartBox";
import { useChartTheme } from "./useChartTheme";

function fmtTime(tsSec: number): string {
  const d = new Date(tsSec * 1000);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function fmtBytesRate(bps: number): string {
  if (bps < 1024) return `${bps.toFixed(0)} B/s`;
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(1)} KB/s`;
  if (bps < 1024 * 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
  return `${(bps / (1024 * 1024 * 1024)).toFixed(2)} GB/s`;
}

function fmtGiB(bytes: number): string {
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
}

interface TelemetryChartGroupProps {
  samples: readonly NodeTelemetrySample[];
  labels: {
    cpu: string;
    memory: string;
    disk: string;
    network: string;
    rx: string;
    tx: string;
    threshold: string;
  };
}

/**
 * Komari 级宿主机多图联动遥测面板：
 * CPU（含 95% 阈值线）、内存、磁盘、网络双向流速，共享十字准星与时间区间缩放。
 */
export function TelemetryChartGroup({ samples, labels }: TelemetryChartGroupProps) {
  const theme = useChartTheme();
  const groupId = "telemetry-" + useId();

  const times = useMemo(() => samples.map((s) => fmtTime(s.ts)), [samples]);

  const baseAxis = useMemo(
    () => ({
      grid: { top: 28, right: 16, bottom: 26, left: 48 },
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
      series: [
        {
          name: labels.cpu,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          data: samples.map((s) => Number(s.cpu_percent.toFixed(1))),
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
      ],
    }),
    [baseAxis, samples, theme, labels.cpu, labels.threshold],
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
        valueFormatter: (val: unknown) => `${val}%`,
      },
      series: [
        {
          name: labels.memory,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          data: samples.map((s) => (s.mem_total_bytes > 0 ? Number(((s.mem_used_bytes / s.mem_total_bytes) * 100).toFixed(1)) : 0)),
          lineStyle: { width: 2, color: theme.info },
          areaStyle: { color: theme.info, opacity: 0.14 },
          markLine: {
            silent: true,
            symbol: "none",
            lineStyle: { color: theme.warning, type: "dashed", opacity: 0.55 },
            data: [{ yAxis: 95 }],
          },
        },
      ],
    }),
    [baseAxis, samples, theme, labels.memory],
  );

  const diskOption = useMemo<EChartsCoreOption>(
    () => ({
      ...baseAxis,
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: { color: theme.textMuted, fontSize: 10, formatter: (v: number) => `${(v / (1024 * 1024 * 1024)).toFixed(0)}G` },
      },
      tooltip: {
        ...baseAxis.tooltip,
        valueFormatter: (val: unknown) => (typeof val === "number" ? fmtGiB(val) : String(val)),
      },
      series: [
        {
          name: labels.disk,
          type: "line",
          smooth: 0.2,
          showSymbol: false,
          data: samples.map((s) => s.disk_used_bytes),
          lineStyle: { width: 2, color: theme.dawn },
          areaStyle: { color: theme.dawn, opacity: 0.12 },
        },
      ],
    }),
    [baseAxis, samples, theme, labels.disk],
  );

  const netOption = useMemo<EChartsCoreOption>(
    () => ({
      ...baseAxis,
      grid: { top: 32, right: 16, bottom: 26, left: 64 },
      legend: {
        top: 2,
        right: 8,
        textStyle: { color: theme.textMuted, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 6,
      },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: theme.gridLine } },
        axisLabel: { color: theme.textMuted, fontSize: 10, formatter: (v: number) => fmtBytesRate(v) },
      },
      tooltip: {
        ...baseAxis.tooltip,
        valueFormatter: (val: unknown) => (typeof val === "number" ? fmtBytesRate(val) : String(val)),
      },
      series: [
        {
          name: labels.rx,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          data: samples.map((s) => s.net_rx_bps),
          lineStyle: { width: 2, color: theme.success },
          areaStyle: { color: theme.success, opacity: 0.12 },
        },
        {
          name: labels.tx,
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          data: samples.map((s) => s.net_tx_bps),
          lineStyle: { width: 2, color: theme.accent },
          areaStyle: { color: theme.accentSoft },
        },
      ],
    }),
    [baseAxis, samples, theme, labels.rx, labels.tx],
  );

  return (
    <div className="grid grid-cols-1 gap-4 compact:grid-cols-2">
      <ChartCard title={labels.cpu}>
        <EChartBox option={cpuOption} group={groupId} height={210} />
      </ChartCard>
      <ChartCard title={labels.memory}>
        <EChartBox option={memOption} group={groupId} height={210} />
      </ChartCard>
      <ChartCard title={labels.network}>
        <EChartBox option={netOption} group={groupId} height={210} />
      </ChartCard>
      <ChartCard title={labels.disk}>
        <EChartBox option={diskOption} group={groupId} height={210} />
      </ChartCard>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) p-4 shadow-(--card-shadow)">
      <p className="type-label mb-1 text-fg-secondary">{title}</p>
      {children}
    </div>
  );
}
