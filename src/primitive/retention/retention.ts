/**
 * 纯函数 GFS（Grandfather-Father-Son）保留策略校验与本地模拟。
 * 规则与后端 internal/control/domain/backup/retention.go 保持一致。
 */

export interface RetentionPolicy {
  readonly keep_last: number;
  readonly hourly: number;
  readonly daily: number;
  readonly weekly: number;
  readonly monthly: number;
  readonly yearly: number;
  readonly max_age_days: number;
  readonly min_keep: number;
}

export const DEFAULT_RETENTION_POLICY: RetentionPolicy = {
  keep_last: 7,
  hourly: 0,
  daily: 7,
  weekly: 4,
  monthly: 6,
  yearly: 0,
  max_age_days: 0,
  min_keep: 1,
};

export function validateRetentionPolicy(p: RetentionPolicy): string | null {
  if (!Number.isInteger(p.keep_last) || p.keep_last < 1) return "keep_last must be an integer >= 1";
  if (!Number.isInteger(p.min_keep) || p.min_keep < 1) return "min_keep must be an integer >= 1";
  for (const [key, val] of [
    ["hourly", p.hourly],
    ["daily", p.daily],
    ["weekly", p.weekly],
    ["monthly", p.monthly],
    ["yearly", p.yearly],
    ["max_age_days", p.max_age_days],
  ] as const) {
    if (!Number.isInteger(val) || val < 0) return `${key} must be an integer >= 0`;
  }
  return null;
}

/** 面向列表与表单的简洁 GFS 摘要文案。 */
export function summarizeRetentionPolicy(p: RetentionPolicy, locale: "zh-CN" | "en" = "zh-CN"): string {
  const isZh = locale === "zh-CN";
  const parts: string[] = [isZh ? `最近 ${p.keep_last}` : `last ${p.keep_last}`];
  if (p.hourly > 0) parts.push(isZh ? `${p.hourly} 时` : `${p.hourly}h`);
  if (p.daily > 0) parts.push(isZh ? `${p.daily} 日` : `${p.daily}d`);
  if (p.weekly > 0) parts.push(isZh ? `${p.weekly} 周` : `${p.weekly}w`);
  if (p.monthly > 0) parts.push(isZh ? `${p.monthly} 月` : `${p.monthly}m`);
  if (p.yearly > 0) parts.push(isZh ? `${p.yearly} 年` : `${p.yearly}y`);
  if (p.max_age_days > 0) parts.push(isZh ? `≤${p.max_age_days}天` : `≤${p.max_age_days}d`);
  return parts.join(" · ");
}
