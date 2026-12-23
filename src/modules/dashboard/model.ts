import type { TelemetrySeriesPoint } from "../../contract/contract";
import type { DashboardWindowMinutes } from "./layout-prefs";

export interface AggregatedTelemetryPoint {
  ts: number;
  cpuPercent: number;
  memPercent: number;
  diskPercent: number;
  rxBps: number;
  txBps: number;
}

export function fmtTelemetryTime(tsSec: number, windowMinutes: DashboardWindowMinutes): string {
  const d = new Date(tsSec * 1000);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  if (windowMinutes >= 360) {
    const mon = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${mon}-${day} ${hh}:${mm}`;
  }
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function fmtBytesRate(bps: number): string {
  if (!Number.isFinite(bps) || bps <= 0) return "0 B/s";
  if (bps < 1024) return `${bps.toFixed(0)} B/s`;
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(1)} KB/s`;
  if (bps < 1024 * 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
  return `${(bps / (1024 * 1024 * 1024)).toFixed(2)} GB/s`;
}

/** 将多节点或单节点遥测样本按时间桶聚合为统一时序点（CPU/内存/磁盘取均值，网络 RX/TX 求和）。 */
export function aggregateTelemetrySeries(
  seriesByNode: ReadonlyMap<string, readonly TelemetrySeriesPoint[]>,
  selectedNodeId: string,
  windowMinutes: DashboardWindowMinutes,
): readonly AggregatedTelemetryPoint[] {
  const bucketSec = windowMinutes <= 15 ? 5 : windowMinutes <= 60 ? 60 : windowMinutes <= 360 ? 300 : 900;
  const buckets = new Map<
    number,
    { cpuSum: number; memSum: number; diskSum: number; rxSum: number; txSum: number; count: number }
  >();

  const entries =
    selectedNodeId === "all"
      ? [...seriesByNode.entries()]
      : seriesByNode.has(selectedNodeId)
        ? [[selectedNodeId, seriesByNode.get(selectedNodeId) ?? []] as const]
        : [];

  for (const [, samples] of entries) {
    for (const s of samples) {
      const bucketTs = Math.floor(s.ts / bucketSec) * bucketSec;
      const cur = buckets.get(bucketTs) ?? { cpuSum: 0, memSum: 0, diskSum: 0, rxSum: 0, txSum: 0, count: 0 };
      const memPct = s.mem_total && s.mem_total > 0 && s.mem_used_avg !== undefined ? (s.mem_used_avg / s.mem_total) * 100 : 0;
      const diskPct = s.disk_total && s.disk_total > 0 && s.disk_used_max !== undefined ? (s.disk_used_max / s.disk_total) * 100 : 0;
      cur.cpuSum += s.cpu_avg ?? 0;
      cur.memSum += memPct;
      cur.diskSum += diskPct;
      cur.rxSum += s.net_rx_bps_avg ?? 0;
      cur.txSum += s.net_tx_bps_avg ?? 0;
      cur.count += 1;
      buckets.set(bucketTs, cur);
    }
  }

  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([ts, agg]) => ({
      ts,
      cpuPercent: agg.count > 0 ? agg.cpuSum / agg.count : 0,
      memPercent: agg.count > 0 ? agg.memSum / agg.count : 0,
      diskPercent: agg.count > 0 ? agg.diskSum / agg.count : 0,
      rxBps: agg.rxSum,
      txBps: agg.txSum,
    }));
}
