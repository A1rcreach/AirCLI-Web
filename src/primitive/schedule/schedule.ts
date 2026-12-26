/**
 * 纯函数 5 段 Cron 调度解析、校验、人类可读预览与 IANA 时区下下次触发计算。
 * 零业务依赖、零系统时钟读取（调用方显式传入参考时刻 from）。
 *
 * 语义与后端 `AirCLI-CTL/internal/primitive/schedule` 严格对齐（受 `schedule.test.ts` 共享边界向量矩阵守卫）：
 * - 5 段表达式（分/时/日/月/周）+ 4 个宏（@hourly / @daily / @weekly / @monthly），周日支持 0 与 7；
 * - DOM 与 DOW 同时非通配时采用并集（OR）语义；
 * - 时区仅接受 IANA 名称，拒绝纯数字偏移（对齐 Go `time.LoadLocation`）；
 * - DST 春季跳时跳过不存在本地时刻，秋季重叠仅在首次出现触发一次；不可达日历日期（如 2 月 31 日）有界终止。
 */

export interface ScheduleSpec {
  /** 归一化后的 5 段表达式（宏已展开） */
  readonly normalized: string;
  /** 原始输入（已 trim） */
  readonly raw: string;
  readonly minute: ReadonlySet<number>;
  readonly hour: ReadonlySet<number>;
  readonly dom: ReadonlySet<number>;
  readonly month: ReadonlySet<number>;
  readonly dow: ReadonlySet<number>;
  readonly domWild: boolean;
  readonly dowWild: boolean;
}

export type ScheduleValidationResult =
  | { readonly ok: true; readonly spec: ScheduleSpec }
  | { readonly ok: false; readonly error: string };

const MACROS: Readonly<Record<string, string>> = {
  "@hourly": "0 * * * *",
  "@daily": "0 0 * * *",
  "@weekly": "0 0 * * 0",
  "@monthly": "0 0 1 * *",
};

const MONTH_NAMES: Readonly<Record<string, number>> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
  JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
};

const DOW_NAMES: Readonly<Record<string, number>> = {
  SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6,
};

function parseAtom(token: string, min: number, max: number, names: Readonly<Record<string, number>> | null): number {
  if (!token) throw new Error("empty value");
  const upper = token.toUpperCase();
  const named = names?.[upper];
  if (named !== undefined) {
    return named;
  }
  if (!/^\d+$/.test(token)) {
    throw new Error(`invalid token "${token}"`);
  }
  const n = Number(token);
  if (n < min || n > max) {
    throw new Error(`value ${n} out of range [${min}..${max}]`);
  }
  return n;
}

function parseField(
  field: string,
  min: number,
  max: number,
  names: Readonly<Record<string, number>> | null,
  foldSevenToZero: boolean,
): { values: Set<number>; wild: boolean } {
  if (!field) throw new Error("empty field");
  const values = new Set<number>();
  const wild = field === "*";
  const parts = field.split(",");
  for (const part of parts) {
    if (!part) throw new Error(`empty list item in "${field}"`);
    const slashParts = part.split("/");
    if (slashParts.length > 2) throw new Error(`invalid step syntax "${part}"`);
    const rangePart = slashParts[0] ?? "";
    let step = 1;
    if (slashParts.length === 2) {
      const stepStr = slashParts[1] ?? "";
      if (!/^\d+$/.test(stepStr)) throw new Error(`invalid step "${stepStr}"`);
      step = Number(stepStr);
      if (step <= 0) throw new Error(`step must be > 0, got ${step}`);
    }

    let lo: number;
    let hi: number;
    if (rangePart === "*") {
      lo = min;
      hi = foldSevenToZero ? 6 : max;
    } else if (rangePart.includes("-")) {
      const dashParts = rangePart.split("-");
      if (dashParts.length > 2) throw new Error(`invalid range "${rangePart}"`);
      lo = parseAtom(dashParts[0] ?? "", min, max, names);
      hi = parseAtom(dashParts[1] ?? "", min, max, names);
      if (lo > hi) {
        throw new Error(`range start ${lo} > end ${hi}`);
      }
    } else {
      const v = parseAtom(rangePart, min, max, names);
      lo = v;
      if (slashParts.length === 2) {
        hi = foldSevenToZero && lo <= 6 ? 6 : max;
      } else {
        hi = v;
      }
    }

    for (let v = lo; v <= hi; v += step) {
      values.add(foldSevenToZero && v === 7 ? 0 : v);
    }
  }
  if (values.size === 0) throw new Error(`field "${field}" matched no values`);
  return { values, wild };
}

/** 解析 5 段 cron 表达式或标准宏（@hourly/@daily/@weekly/@monthly），失败时抛出 Error。 */
export function parseSchedule(expr: string): ScheduleSpec {
  const raw = expr.trim();
  if (!raw) throw new Error("empty cron expression");
  let expanded = raw;
  if (raw.startsWith("@")) {
    const macro = MACROS[raw.toLowerCase()];
    if (!macro) throw new Error(`unsupported macro "${raw}"`);
    expanded = macro;
  }
  const fields = expanded.split(/\s+/);
  if (fields.length !== 5) {
    throw new Error(`expected 5 fields, got ${fields.length}`);
  }
  const [f0 = "", f1 = "", f2 = "", f3 = "", f4 = ""] = fields;
  const minute = parseField(f0, 0, 59, null, false);
  const hour = parseField(f1, 0, 23, null, false);
  const dom = parseField(f2, 1, 31, null, false);
  const month = parseField(f3, 1, 12, MONTH_NAMES, false);
  const dow = parseField(f4, 0, 7, DOW_NAMES, true);

  return {
    normalized: fields.join(" "),
    raw,
    minute: minute.values,
    hour: hour.values,
    dom: dom.values,
    month: month.values,
    dow: dow.values,
    domWild: dom.wild,
    dowWild: dow.wild,
  };
}

/** 校验 cron 表达式，返回判别联合结果。 */
export function validateSchedule(expr: string): ScheduleValidationResult {
  try {
    return { ok: true, spec: parseSchedule(expr) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** 校验 IANA 时区名称是否受当前运行时 Intl 支持。 */
export function isValidTimeZone(timeZone: string): boolean {
  const tz = timeZone.trim();
  if (!tz) return false;
  // 对齐 Go time.LoadLocation：拒绝纯数字偏移（如 "+08:00" / "-0500" / "+08"）
  if (/^[+-]\d{2}(?::?\d{2})?$/.test(tz)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(0);
    return true;
  } catch {
    return false;
  }
}

interface ZonedParts {
  readonly year: number;
  readonly month: number; // 1..12
  readonly day: number;   // 1..31
  readonly hour: number;  // 0..23
  readonly minute: number; // 0..59
  readonly dow: number;   // 0..6 (Sun=0)
}

const WEEKDAY_MAP: Readonly<Record<string, number>> = {
  Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
};

function makeFormatter(timeZone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    weekday: "short",
    hourCycle: "h23",
  });
}

function zonedParts(fmt: Intl.DateTimeFormat, ms: number): ZonedParts {
  const parts = fmt.formatToParts(ms);
  let year = 0, month = 0, day = 0, hour = 0, minute = 0, dow = 0;
  for (const p of parts) {
    switch (p.type) {
      case "year": year = Number(p.value); break;
      case "month": month = Number(p.value); break;
      case "day": day = Number(p.value); break;
      case "hour": hour = Number(p.value) % 24; break;
      case "minute": minute = Number(p.value); break;
      case "weekday": dow = WEEKDAY_MAP[p.value] ?? 0; break;
    }
  }
  return { year, month, day, hour, minute, dow };
}

function dayMatches(spec: ScheduleSpec, dom: number, dow: number): boolean {
  if (spec.domWild && spec.dowWild) return true;
  if (spec.domWild) return spec.dow.has(dow);
  if (spec.dowWild) return spec.dom.has(dom);
  return spec.dom.has(dom) || spec.dow.has(dow);
}

export interface NextRunsOptions {
  readonly from: Date;
  readonly timeZone: string;
  readonly count: number;
  /** 最大向前搜索天数（默认 366 * 5 天，避免 Feb 31 死循环） */
  readonly maxSearchDays?: number;
}

/**
 * 在显式 IANA 时区下计算严格晚于 from 的接下来 count 次触发时刻。
 * 使用步进跳跃优化（月/日/时/分），DST 边界精确回退到分钟步进，保证结果与后端一致。
 */
export function nextRuns(expr: string, options: NextRunsOptions): Date[] {
  const { from, timeZone, count, maxSearchDays = 366 * 5 } = options;
  if (count <= 0) return [];
  if (!isValidTimeZone(timeZone)) {
    throw new Error(`invalid IANA time zone "${timeZone}"`);
  }
  const spec = parseSchedule(expr);
  const fmt = makeFormatter(timeZone);

  // Start strictly after `from`, aligned to whole minute boundary
  let cursorMs = Math.floor(from.getTime() / 60_000) * 60_000 + 60_000;
  const limitMs = cursorMs + maxSearchDays * 86_400_000;
  const results: Date[] = [];
  while (results.length < count && cursorMs <= limitMs) {
    const p = zonedParts(fmt, cursorMs);

    if (!spec.month.has(p.month)) {
      // Jump ahead by ~24h (safe across DST), or 1h if near month boundary
      cursorMs += p.day < 27 ? 24 * 3_600_000 : 3_600_000;
      continue;
    }

    if (!dayMatches(spec, p.day, p.dow)) {
      // Advance by remaining hours of the day, minus 2h DST safety cushion
      const remainMin = (23 - p.hour) * 60 + (60 - p.minute);
      const jumpMin = remainMin > 180 ? remainMin - 120 : Math.min(remainMin, 60);
      cursorMs += Math.max(jumpMin, 1) * 60_000;
      continue;
    }

    if (!spec.hour.has(p.hour)) {
      // Jump to start of next hour (minute 0), capped to 60 min for DST safety
      const jumpMin = 60 - p.minute;
      cursorMs += Math.max(jumpMin, 1) * 60_000;
      continue;
    }

    if (!spec.minute.has(p.minute)) {
      cursorMs += 60_000;
      continue;
    }

    // DST 秋季回拨重复出现的本地墙钟时刻仅在首次（较早的 UTC 时刻）触发一次（对齐后端 schedule.go 的 time.Date 语义）。
    // 判定只依赖候选自身：若 60 分钟或 30 分钟（兼容 Lord Howe 等半小时回拨）之前的本地墙钟键与当前相同，
    // 则当前是第二次出现，无论参考时刻 from 落在何处都跳过。
    if (!isRepeatedWallClockOccurrence(fmt, cursorMs, p)) {
      results.push(new Date(cursorMs));
    }
    cursorMs += 60_000;
  }

  return results;
}

const DOW_LABELS_ZH = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;
const DOW_LABELS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const FALL_BACK_SHIFTS_MS = [3_600_000, 1_800_000] as const;

function wallKey(p: ZonedParts): string {
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

/** 候选时刻是否为秋季回拨后重复出现的同一本地墙钟分钟。 */
function isRepeatedWallClockOccurrence(fmt: Intl.DateTimeFormat, cursorMs: number, p: ZonedParts): boolean {
  const key = wallKey(p);
  return FALL_BACK_SHIFTS_MS.some((shift) => wallKey(zonedParts(fmt, cursorMs - shift)) === key);
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 生成面向运维人员的简洁人类可读调度语义说明（非法表达式返回 null）。 */
export function describeSchedule(expr: string, locale: "zh-CN" | "en" = "zh-CN"): string | null {
  const res = validateSchedule(expr);
  if (!res.ok) return null;
  const { spec } = res;
  const isZh = locale === "zh-CN";
  const fields = spec.normalized.split(" ");
  const [fMin, fHour, fDom, fMon, fDow] = fields as [string, string, string, string, string];

  // Every N minutes
  const everyMin = /^\*\/(\d+)$/.exec(fMin);
  if (everyMin && fHour === "*" && fDom === "*" && fMon === "*" && fDow === "*") {
    const n = Number(everyMin[1]);
    return isZh ? `每 ${n} 分钟执行` : `Every ${n} minutes`;
  }

  // Every N hours at specific minute
  const everyHour = /^\*\/(\d+)$/.exec(fHour);
  if (everyHour && spec.minute.size === 1 && fDom === "*" && fMon === "*" && fDow === "*") {
    const n = Number(everyHour[1]);
    const m = [...spec.minute][0] ?? 0;
    return isZh ? `每 ${n} 小时第 ${pad2(m)} 分执行` : `Every ${n} hours at :${pad2(m)}`;
  }

  // Hourly
  if (fHour === "*" && spec.minute.size === 1 && fDom === "*" && fMon === "*" && fDow === "*") {
    const m = [...spec.minute][0] ?? 0;
    return isZh
      ? (m === 0 ? "每小时整点执行" : `每小时第 ${pad2(m)} 分执行`)
      : `Hourly at :${pad2(m)}`;
  }

  // Daily at HH:MM
  if (spec.minute.size === 1 && spec.hour.size === 1 && fDom === "*" && fMon === "*" && fDow === "*") {
    const h = [...spec.hour][0] ?? 0;
    const m = [...spec.minute][0] ?? 0;
    return isZh ? `每天 ${pad2(h)}:${pad2(m)} 执行` : `Daily at ${pad2(h)}:${pad2(m)}`;
  }

  // Weekly on specific day(s) at HH:MM
  if (spec.minute.size === 1 && spec.hour.size === 1 && fDom === "*" && fMon === "*" && !spec.dowWild) {
    const h = [...spec.hour][0] ?? 0;
    const m = [...spec.minute][0] ?? 0;
    const days = [...spec.dow].sort((a, b) => a - b).map((d) => (isZh ? DOW_LABELS_ZH[d] : DOW_LABELS_EN[d]));
    return isZh
      ? `每${days.join("、")} ${pad2(h)}:${pad2(m)} 执行`
      : `Weekly on ${days.join(", ")} at ${pad2(h)}:${pad2(m)}`;
  }

  // Monthly on specific day(s) at HH:MM
  if (spec.minute.size === 1 && spec.hour.size === 1 && !spec.domWild && fMon === "*" && fDow === "*") {
    const h = [...spec.hour][0] ?? 0;
    const m = [...spec.minute][0] ?? 0;
    const days = [...spec.dom].sort((a, b) => a - b);
    return isZh
      ? `每月 ${days.join("、")} 日 ${pad2(h)}:${pad2(m)} 执行`
      : `Monthly on day ${days.join(", ")} at ${pad2(h)}:${pad2(m)}`;
  }

  return isZh ? `Cron 计划：${spec.normalized}` : `Cron schedule: ${spec.normalized}`;
}
