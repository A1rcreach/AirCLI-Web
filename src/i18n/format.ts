import type { Locale } from "./locale";

/** Unix 秒 → 本地日期时间（年-月-日 时:分[:秒]），各页面统一用这一个格式。 */
export function formatDateTime(locale: Locale, unixSeconds: number, { seconds = false }: { seconds?: boolean } = {}): string {
  return new Date(unixSeconds * 1000).toLocaleString(locale, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: seconds ? "2-digit" : undefined, hour12: false });
}

/** 距离现在多久（“3 天后”“5 分钟前”），取最大的合适单位。 */
export function formatRelative(locale: Locale, unixSeconds: number, nowSeconds: number): string {
  const diff = unixSeconds - nowSeconds;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [unit, size] of units) if (abs >= size) return rtf.format(Math.round(diff / size), unit);
  return rtf.format(Math.round(diff), "second");
}

/** 剩余天数，不足一天按一天算（“剩 1 天”到当天结束为止）；已过的时刻为 0 或负。证书到期用。 */
export function daysUntil(unixSeconds: number, nowSeconds: number): number {
  return Math.ceil((unixSeconds - nowSeconds) / 86400);
}

/** 时长（秒）→ 能整除的最大单位（“12 小时”“90 秒”）；配置里的 TTL、宽限期、锁定时长用。 */
export function formatDuration(locale: Locale, seconds: number): string {
  const units: [Intl.NumberFormatOptions["unit"], number][] = [["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [unit, size] of units) if (seconds >= size && seconds % size === 0) return new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(seconds / size);
  return new Intl.NumberFormat(locale, { style: "unit", unit: "second", unitDisplay: "long" }).format(seconds);
}
