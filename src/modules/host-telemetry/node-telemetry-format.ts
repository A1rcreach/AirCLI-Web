import type { OpticalRingTone } from "../../components/visual";
import { formatByteRate, splitByteRate } from "../../primitive/bytes";

export function pct(used: number, total: number): number | undefined {
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) return undefined;
  return Math.max(0, Math.min(100, (used / total) * 100));
}

export function fmtBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KiB", "MiB", "GiB", "TiB"] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[unit] ?? "B"}`;
}

export const fmtRate = formatByteRate;
export const splitRate = splitByteRate;

export function fmtUptime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "—";
  const days = Math.floor(sec / 86_400);
  const hours = Math.floor((sec % 86_400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

export function ringTone(
  value: number | undefined,
  base: "cpu" | "memory" | "disk",
): OpticalRingTone {
  if (value === undefined) return base;
  if (value >= 90) return "danger";
  if (value >= 75) return "warning";
  return base;
}

