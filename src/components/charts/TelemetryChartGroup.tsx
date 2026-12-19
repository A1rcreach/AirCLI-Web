import { useId, useMemo, type ReactNode } from "react";
import * as m from "motion/react-m";
import type { EChartsCoreOption } from "echarts/core";
import type { NodeTelemetrySample } from "../../contract/contract";
import { SPRING_STAGE } from "../../motion";
import { MetricIcon, type MetricIconKind } from "../visual";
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
  if (!Number.isFinite(bps) || bps <= 0) return "0 B/s";
  if (bps < 1024) return `${bps.toFixed(0)} B/s`;
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(1)} KB/s`;
  if (bps < 1024 * 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
  return `${(bps / (1024 * 1024 * 1024)).toFixed(2)} GB/s`;
}

function fmtGiB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 GiB";
  const gib = bytes / (1024 * 1024 * 1024);
  return `${gib >= 100 ? gib.toFixed(0) : gib.toFixed(1)} GiB`;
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
 * Sentinel 宿主机多图联动遥测面板：
 * CPU（含 95% 阈值线）、内存、网络双向流速、磁盘，每卡顶栏配备 MetricIcon 彩色微光徽章与实时当前值。
 */
export function TelemetryChartGroup({ samples, labels }: TelemetryChartGroupProps) {
  const theme = useChartTheme();
  const groupId = "telemetry-" + useId();

  const times = useMemo(() => samples.map((s) => fmtTime(s.ts)), [samples]);
  const latest = samples.length > 0 ? samples[samples.length - 1] : undefined;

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
          data: samples.map((s) =>
            s.mem_total_bytes > 0 ? Number(((s.mem_used_bytes / s.mem_total_bytes) * 100).toFixed(1)) : 0,
          ),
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
      ],
    }),
    [baseAxis, samples, theme, labels.memory, labels.threshold],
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
          formatter: (v: number) => `${(v / (1024 * 1024 * 1024)).toFixed(0)}G`,
        },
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
          lineStyle: { width: 2, color: theme.warm },
          areaStyle: { color: theme.warm, opacity: 0.12 },
        },
      ],
    }),
    [baseAxis, samples, theme, labels.disk],
  );

  const netOption = useMemo<EChartsCoreOption>(
    () => ({
      ...baseAxis,
      grid: { top: 28, right: 16, bottom: 26, left: 64 },
      legend: {
        top: 0,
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

  const cpuValue = latest ? `${latest.cpu_percent.toFixed(1)}%` : "—";
  const memPct =
    latest && latest.mem_total_bytes > 0
      ? ((latest.mem_used_bytes / latest.mem_total_bytes) * 100).toFixed(1)
      : null;
  const memValue =
    latest && memPct !== null ? `${fmtGiB(latest.mem_used_bytes)} · ${memPct}%` : "—";
  const netValue = latest ? (
    <span className="inline-flex items-center gap-2">
      <span className="text-state-success">↓ {fmtBytesRate(latest.net_rx_bps)}</span>
      <span className="text-state-info">↑ {fmtBytesRate(latest.net_tx_bps)}</span>
    </span>
  ) : (
    "—"
  );
  const diskPct =
    latest && latest.disk_total_bytes > 0
      ? ((latest.disk_used_bytes / latest.disk_total_bytes) * 100).toFixed(1)
      : null;
  const diskValue =
    latest && diskPct !== null ? `${fmtGiB(latest.disk_used_bytes)} · ${diskPct}%` : "—";

  return (
    <div className="grid grid-cols-1 gap-4 compact:grid-cols-2">
      <ChartCard title={labels.cpu} icon="cpu" current={cpuValue} delay={0}>
        <EChartBox option={cpuOption} group={groupId} height={210} />
      </ChartCard>
      <ChartCard title={labels.memory} icon="memory" current={memValue} delay={0.04}>
        <EChartBox option={memOption} group={groupId} height={210} />
      </ChartCard>
      <ChartCard title={labels.network} icon="network" current={netValue} delay={0.08}>
        <EChartBox option={netOption} group={groupId} height={210} />
      </ChartCard>
      <ChartCard title={labels.disk} icon="disk" current={diskValue} delay={0.12}>
        <EChartBox option={diskOption} group={groupId} height={210} />
      </ChartCard>
    </div>
  );
}

function ChartCard({
  title,
  icon,
  current,
  delay,
  children,
}: {
  readonly title: string;
  readonly icon: MetricIconKind;
  readonly current: ReactNode;
  readonly delay: number;
  readonly children: ReactNode;
}) {
  return (
    <m.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...SPRING_STAGE, delay }}
      className="rounded-xl border border-line-subtle/50 bg-inset/35 p-4"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <MetricIcon kind={icon} tinted size="sm" />
          <p className="truncate text-xs font-medium text-fg-secondary">{title}</p>
        </div>
        <div className="shrink-0 font-mono text-xs font-semibold tabular-nums text-fg">
          {current}
        </div>
      </div>
      {children}
    </m.div>
  );
}
