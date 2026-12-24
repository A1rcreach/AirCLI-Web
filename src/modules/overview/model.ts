import type { NodeTelemetrySnapshot } from "../../contract/contract";
import { resolveHostMeta, type ResolvedHostMeta } from "../../node-scope/host-meta";
import type { HairlineMeterTone } from "../../components/visual";
import { asNodeStatus, type NodeRecord, type NodeStatus } from "../nodes/public";
import {
  resolveHostDirectory,
  telemetryForEntry,
  type HostDirectory,
  type HostDirectoryRecord,
} from "../../node-scope/host-directory";

export type HostFilter = "all" | "attention" | "online" | "offline" | "highLoad" | "favorite";

export type HostAttentionReason = "offline" | "revoked" | "joining" | "stale" | "pendingSync" | "failedService";

export interface HostWallItem {
  readonly node: NodeRecord;
  readonly id: string;
  readonly name: string;
  readonly status: NodeStatus;
  readonly online: boolean;
  /** 仅在线主机暴露实时遥测，避免离线主机误显示过期百分比 */
  readonly telemetry?: NodeTelemetrySnapshot;
  readonly isLocal: boolean;
  readonly isHub: boolean;
  readonly isSpoke: boolean;
  readonly isFavorite: boolean;
  readonly cpuPercent?: number;
  readonly memPercent?: number;
  readonly diskPercent?: number;
  readonly loadPercent?: number;
  readonly isHighLoad: boolean;
  readonly needsAttention: boolean;
  readonly attentionReason?: HostAttentionReason;
  readonly meta: ResolvedHostMeta;
  readonly regionFlag: string | null;
  readonly regionCode?: string;
  readonly osLabel?: string;
  readonly address?: string;
}

const HIGH_CPU = 80;
const HIGH_MEM = 85;
const HIGH_DISK = 90;

export function pct(used: number, total: number): number | undefined {
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) return undefined;
  return Math.max(0, Math.min(100, (used / total) * 100));
}

export interface FormattedMeasure {
  readonly value: string;
  readonly unit: string;
}

export function formatRateParts(bps: number): FormattedMeasure {
  if (!Number.isFinite(bps) || bps <= 0) return { value: "0", unit: "B/s" };
  if (bps < 1024) return { value: String(Math.round(bps)), unit: "B/s" };
  if (bps < 1024 * 1024) return { value: (bps / 1024).toFixed(1), unit: "KB/s" };
  if (bps < 1024 * 1024 * 1024) return { value: (bps / (1024 * 1024)).toFixed(2), unit: "MB/s" };
  return { value: (bps / (1024 * 1024 * 1024)).toFixed(2), unit: "GB/s" };
}

export function formatRate(bps: number): string {
  const { value, unit } = formatRateParts(bps);
  return `${value} ${unit}`;
}

export function formatBytesParts(bytes: number): FormattedMeasure {
  if (!Number.isFinite(bytes) || bytes <= 0) return { value: "0", unit: "B" };
  const units = ["B", "KiB", "MiB", "GiB", "TiB"] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return {
    value: value >= 100 ? value.toFixed(0) : value.toFixed(1),
    unit: units[unit] ?? "B",
  };
}

export function formatBytes(bytes: number): string {
  const { value, unit } = formatBytesParts(bytes);
  return `${value} ${unit}`;
}

export function formatUptime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "—";
  const days = Math.floor(sec / 86_400);
  const hours = Math.floor((sec % 86_400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

export function meterToneForMetric(
  percent: number | undefined,
  baseTone: "cpu" | "memory" | "disk" | "network",
): HairlineMeterTone {
  if (percent === undefined) return baseTone;
  if (percent >= 90) return "danger";
  if (percent >= 75) return "warning";
  return baseTone;
}

/** 统一托管主机目录：直接消费后端 node.list 唯一真相源 */
export function resolveOverviewHostDirectory(params: {
  nodes: readonly NodeRecord[];
  hubMode?: string;
  hubNodeId?: string;
  localHostId: string;
}): HostDirectory<NodeRecord & HostDirectoryRecord> {
  return resolveHostDirectory({
    hubMode: params.hubMode,
    hubNodeId: params.hubNodeId,
    nodes: params.nodes,
    localHostId: params.localHostId,
  });
}

/** 由统一主机目录生成主机墙条目 */
export function buildHostWallItems(params: {
  directory: HostDirectory<NodeRecord>;
  telemetry: readonly NodeTelemetrySnapshot[];
  favorites: readonly string[];
  hubFailedServices: number;
}): HostWallItem[] {
  const favSet = new Set(params.favorites);

  const items: HostWallItem[] = params.directory.entries.map((entry) => {
    const node = entry.record;
    const status = asNodeStatus(node.status);
    const online = status === "online";
    const sample = online ? telemetryForEntry(entry, params.telemetry) : undefined;
    const isLocal = entry.local;
    const isHub = entry.hub;
    const isSpoke = entry.spoke;
    const cpuPercent =
      sample?.cpu_percent !== undefined ? Math.max(0, Math.min(100, sample.cpu_percent)) : undefined;
    const memPercent =
      sample?.mem_used_bytes !== undefined && sample?.mem_total_bytes !== undefined
        ? pct(sample.mem_used_bytes, sample.mem_total_bytes)
        : undefined;
    const diskPercent =
      sample?.disk_used_bytes !== undefined && sample?.disk_total_bytes !== undefined
        ? pct(sample.disk_used_bytes, sample.disk_total_bytes)
        : undefined;
    const loadPercent =
      sample?.load1 !== undefined && sample?.static?.logical_cores && sample.static.logical_cores > 0
        ? Math.max(0, Math.min(100, (sample.load1 / sample.static.logical_cores) * 100))
        : undefined;
    const isHighLoad = Boolean(
      online &&
        sample &&
        ((cpuPercent !== undefined && cpuPercent >= HIGH_CPU) ||
          (memPercent !== undefined && memPercent >= HIGH_MEM) ||
          (diskPercent !== undefined && diskPercent >= HIGH_DISK)),
    );

    let attentionReason: HostAttentionReason | undefined;
    if (status === "offline") attentionReason = "offline";
    else if (status === "revoked") attentionReason = "revoked";
    else if (status === "joining") attentionReason = "joining";
    else if (isLocal && params.hubFailedServices > 0) attentionReason = "failedService";
    else if (node.inventoryStale) attentionReason = "stale";
    else if (node.pendingGeneration > node.appliedGeneration) attentionReason = "pendingSync";

    const meta = resolveHostMeta({
      id: entry.id,
      name: entry.name,
      labels: node.labels,
      region: node.labels.region,
      country: node.labels.country,
      os: node.labels.os,
      arch: node.labels.arch,
      capabilities: node.capabilities,
      role: node.labels.role,
      isHub,
    });

    const regionCode = meta.region?.code ?? node.labels.country ?? node.labels.region;
    return {
      node,
      id: entry.id,
      name: entry.name,
      status,
      online,
      telemetry: sample,
      isLocal,
      isHub,
      isSpoke,
      isFavorite: favSet.has(entry.id),
      cpuPercent,
      memPercent,
      diskPercent,
      loadPercent,
      isHighLoad,
      needsAttention: attentionReason !== undefined,
      attentionReason,
      meta,
      regionFlag: meta.region?.flag ?? null,
      regionCode,
      osLabel: meta.os.label || undefined,
      address: node.labels.ip || node.labels.address || node.labels.host,
    };
  });

  return sortHostWall(items);
}

function defaultStatusRank(item: HostWallItem): number {
  if (item.online && (item.isHub || item.isLocal)) return 0;
  if (item.online) return 1;
  if (item.status === "offline" || item.status === "revoked") return 2;
  return 3;
}

function attentionRank(item: HostWallItem): number {
  if (item.status === "offline" || item.status === "revoked") return 0;
  if (item.needsAttention) return 1;
  if (item.isHighLoad) return 2;
  return 3;
}

/**
 * 主机墙排序：
 * - 默认模式（default）：收藏 → 在线 Hub → 在线边缘 → 离线/吊销 → 加入中 → 名称字典序；
 * - 异常优先模式（attention）：离线/吊销 → 待关注 → 高负载 → 收藏 → Hub → 名称字典序。
 */
export function sortHostWall(
  items: readonly HostWallItem[],
  mode: "default" | "attention" = "default",
): HostWallItem[] {
  return [...items].sort((a, b) => {
    if (mode === "attention") {
      const ar = attentionRank(a) - attentionRank(b);
      if (ar !== 0) return ar;
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      if (a.isHub !== b.isHub) return a.isHub ? -1 : 1;
      return a.name.localeCompare(b.name);
    }
    if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
    const sr = defaultStatusRank(a) - defaultStatusRank(b);
    if (sr !== 0) return sr;
    return a.name.localeCompare(b.name);
  });
}

export function filterHostWall(
  items: readonly HostWallItem[],
  filter: HostFilter,
  query: string,
  regionKey?: string | null,
): HostWallItem[] {
  const q = query.trim().toLowerCase();
  const filtered = items.filter((item) => {
    if (regionKey && item.meta.region?.key !== regionKey) return false;
    if (filter === "attention" && !item.needsAttention && !item.isHighLoad) return false;
    if (filter === "online" && !item.online) return false;
    if (filter === "offline" && item.online) return false;
    if (filter === "highLoad" && !item.isHighLoad) return false;
    if (filter === "favorite" && !item.isFavorite) return false;
    if (!q) return true;
    const haystack = [
      item.name,
      item.id,
      item.address ?? "",
      item.regionCode ?? "",
      item.meta.region?.nameZh ?? "",
      item.meta.region?.nameEn ?? "",
      item.osLabel ?? "",
      ...Object.values(item.node.labels),
      ...item.node.capabilities,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
  return filter === "attention" ? sortHostWall(filtered, "attention") : filtered;
}

