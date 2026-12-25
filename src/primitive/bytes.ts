/**
 * 领域无关的字节速率与容量格式化原语（二进制 1024 进制）。
 */

export type ByteRateUnit = "B/s" | "KB/s" | "MB/s" | "GB/s";

export interface ByteRateParts {
  readonly value: number;
  readonly decimals: number;
  readonly unit: ByteRateUnit;
}

const KIB = 1024;
const MIB = 1024 * 1024;
const GIB = 1024 * 1024 * 1024;

/** 将字节速率拆分为数值、建议小数位与单位（供滚转数字或文本拼接共用）。 */
export function splitByteRate(bps: number): ByteRateParts {
  if (!Number.isFinite(bps) || bps <= 0) return { value: 0, decimals: 0, unit: "B/s" };
  if (bps < KIB) return { value: Math.round(bps), decimals: 0, unit: "B/s" };
  if (bps < MIB) return { value: bps / KIB, decimals: 1, unit: "KB/s" };
  if (bps < GIB) return { value: bps / MIB, decimals: 2, unit: "MB/s" };
  return { value: bps / GIB, decimals: 2, unit: "GB/s" };
}

/** 格式化字节速率为紧凑字符串（如 512 B/s、1.5 KB/s、2.30 MB/s）。 */
export function formatByteRate(bps: number): string {
  const parts = splitByteRate(bps);
  return `${parts.value.toFixed(parts.decimals)} ${parts.unit}`;
}

/** 格式化可空字节速率；缺失或非有限数值返回 "—"。 */
export function formatOptionalByteRate(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps)) return "—";
  return formatByteRate(bps);
}

/** 格式化字节数为 GiB；未指定 decimals 时 ≥100 取整、否则保留 1 位小数。 */
export function formatGiB(bytes: number, decimals?: number): string {
  const gib = bytes / GIB;
  const d = decimals ?? (gib >= 100 ? 0 : 1);
  return `${gib.toFixed(d)} GiB`;
}

/** 格式化可空字节数为 GiB；缺失或非有限数值返回 "—"，≤0 返回 "0 GiB"。 */
export function formatOptionalGiB(bytes: number | null | undefined, decimals?: number): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return "—";
  if (bytes <= 0) return "0 GiB";
  return formatGiB(bytes, decimals);
}
