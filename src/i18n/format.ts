import type { Locale } from "./locale";

/** 时间显示偏好（配置项 ui.time_zone / ui.time_format / ui.time_relative） */
export interface TimePrefs {
  zone: "local" | "UTC";
  style: "locale" | "iso";
  /** 列表里的时间显示成“3 分钟前”，悬停显示精确时间 */
  relative: boolean;
}

export const DEFAULT_TIME_PREFS: TimePrefs = { zone: "local", style: "locale", relative: true };

/** 按语言与时间偏好格式化；界面里所有时间都经过它，页面不自己调 toLocaleString。 */
export interface Formatter {
  prefs: TimePrefs;
  /** Unix 秒 → 日期时间；locale 风格是“年-月-日 时:分[:秒]”，iso 风格是 ISO 8601（带偏移或 Z）。 */
  dateTime(unixSeconds: number, options?: { seconds?: boolean }): string;
  /** 距离现在多久（“3 天后”“5 分钟前”），取最大的合适单位。 */
  relative(unixSeconds: number, nowSeconds: number): string;
}

const pad = (n: number): string => String(n).padStart(2, "0");

function iso(unixSeconds: number, zone: TimePrefs["zone"], seconds: boolean): string {
  const d = new Date(unixSeconds * 1000);
  const utc = zone === "UTC";
  const get = {
    y: utc ? d.getUTCFullYear() : d.getFullYear(),
    mo: (utc ? d.getUTCMonth() : d.getMonth()) + 1,
    d: utc ? d.getUTCDate() : d.getDate(),
    h: utc ? d.getUTCHours() : d.getHours(),
    mi: utc ? d.getUTCMinutes() : d.getMinutes(),
    s: utc ? d.getUTCSeconds() : d.getSeconds(),
  };
  const offset = -d.getTimezoneOffset();
  const suffix = utc ? "Z" : (offset < 0 ? "-" : "+") + pad(Math.floor(Math.abs(offset) / 60)) + ":" + pad(Math.abs(offset) % 60);
  return `${get.y}-${pad(get.mo)}-${pad(get.d)}T${pad(get.h)}:${pad(get.mi)}${seconds ? ":" + pad(get.s) : ""}${suffix}`;
}

export function createFormatter(locale: Locale, prefs: TimePrefs = DEFAULT_TIME_PREFS): Formatter {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [["day", 86400], ["hour", 3600], ["minute", 60]];
  return {
    prefs,
    dateTime(unixSeconds, { seconds = false } = {}) {
      if (prefs.style === "iso") return iso(unixSeconds, prefs.zone, seconds);
      const text = new Date(unixSeconds * 1000).toLocaleString(locale, {
        year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: seconds ? "2-digit" : undefined, hour12: false,
        timeZone: prefs.zone === "UTC" ? "UTC" : undefined,
      });
      return prefs.zone === "UTC" ? text + " UTC" : text;
    },
    relative(unixSeconds, nowSeconds) {
      const diff = unixSeconds - nowSeconds;
      const abs = Math.abs(diff);
      for (const [unit, size] of units) if (abs >= size) return rtf.format(Math.round(diff / size), unit);
      return rtf.format(Math.round(diff), "second");
    },
  };
}

/** 剩余天数，不足一天按一天算（“剩 1 天”到当天结束为止）；已过的时刻为 0 或负。证书到期用。 */
export function daysUntil(unixSeconds: number, nowSeconds: number): number {
  return Math.ceil((unixSeconds - nowSeconds) / 86400);
}

/** 字节量：iec 用 1024 进位（KiB、MiB），si 用 1000 进位（kB、MB）；配置项 ui.byte_unit。 */
export function formatBytes(locale: Locale, bytes: number, unit: "iec" | "si"): string {
  const base = unit === "iec" ? 1024 : 1000;
  const names = unit === "iec" ? ["B", "KiB", "MiB", "GiB", "TiB"] : ["B", "kB", "MB", "GB", "TB"];
  let v = bytes;
  let i = 0;
  while (Math.abs(v) >= base && i < names.length - 1) {
    v /= base;
    i += 1;
  }
  const digits = i === 0 || v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(v) + " " + names[i];
}

/** 时长（秒）→ 能整除的最大单位；配置里的 TTL、宽限期、锁定时长和后端文案的 duration 参数都用它。
 * 中文用「N 天 / N 小时 / N 分钟 / N 秒」（数字与单位之间有空格），不用 Intl 的 long（会给出「90秒钟」，和文案「…后」拼在一起就成了「90秒钟后」）。
 * 英文仍走 Intl long（“90 seconds”“10 minutes”）。
 */
export function formatDuration(locale: Locale, seconds: number): string {
  if (locale === "zh-CN") {
    const units: [string, number][] = [["天", 86400], ["小时", 3600], ["分钟", 60], ["秒", 1]];
    for (const [unit, size] of units) if (seconds >= size && seconds % size === 0) return seconds / size + " " + unit;
    return seconds + " 秒";
  }
  const units: [Intl.NumberFormatOptions["unit"], number][] = [["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [unit, size] of units) if (seconds >= size && seconds % size === 0) return new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(seconds / size);
  return new Intl.NumberFormat(locale, { style: "unit", unit: "second", unitDisplay: "long" }).format(seconds);
}
