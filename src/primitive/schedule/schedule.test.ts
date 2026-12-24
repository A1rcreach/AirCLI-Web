import { describe, expect, it } from "vitest";
import { describeSchedule, isValidTimeZone, nextRuns, parseSchedule, validateSchedule } from "./index";

describe("primitive/schedule", () => {
  it("parses standard 5-field cron and macros", () => {
    expect(parseSchedule("@daily").normalized).toBe("0 0 * * *");
    expect(parseSchedule("@hourly").normalized).toBe("0 * * * *");
    expect(parseSchedule("@weekly").normalized).toBe("0 0 * * 0");
    expect(parseSchedule("@monthly").normalized).toBe("0 0 1 * *");

    const spec = parseSchedule("15,45 2-4/2 1,15 JAN-MAR MON-FRI");
    expect([...spec.minute]).toEqual([15, 45]);
    expect([...spec.hour]).toEqual([2, 4]);
    expect([...spec.dom]).toEqual([1, 15]);
    expect([...spec.month]).toEqual([1, 2, 3]);
    expect([...spec.dow]).toEqual([1, 2, 3, 4, 5]);
  });

  it("supports dow=7 as Sunday (0)", () => {
    const spec = parseSchedule("0 3 * * 7");
    expect(spec.dow.has(0)).toBe(true);
    expect(spec.dow.size).toBe(1);
  });

  it("rejects malformed cron expressions", () => {
    expect(validateSchedule("").ok).toBe(false);
    expect(validateSchedule("* * *").ok).toBe(false);
    expect(validateSchedule("@yearly").ok).toBe(false);
    expect(validateSchedule("60 * * * *").ok).toBe(false);
    expect(validateSchedule("0 24 * * *").ok).toBe(false);
    expect(validateSchedule("0 0 0 * *").ok).toBe(false);
    expect(validateSchedule("*/0 * * * *").ok).toBe(false);
    expect(validateSchedule("5-2 * * * *").ok).toBe(false);
  });

  it("validates IANA time zones", () => {
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Asia/Shanghai")).toBe(true);
    expect(isValidTimeZone("America/New_York")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });

  it("computes nextRuns strictly after from in UTC and Asia/Shanghai", () => {
    const from = new Date("2026-06-01T03:00:00Z");
    const utcRuns = nextRuns("0 3 * * *", { from, timeZone: "UTC", count: 3 });
    expect(utcRuns.map((d) => d.toISOString())).toEqual([
      "2026-06-02T03:00:00.000Z",
      "2026-06-03T03:00:00.000Z",
      "2026-06-04T03:00:00.000Z",
    ]);

    // 03:00 Asia/Shanghai == 19:00 UTC previous day
    const shRuns = nextRuns("0 3 * * *", { from: new Date("2026-06-01T18:59:00Z"), timeZone: "Asia/Shanghai", count: 2 });
    expect(shRuns.map((d) => d.toISOString())).toEqual([
      "2026-06-01T19:00:00.000Z",
      "2026-06-02T19:00:00.000Z",
    ]);
  });

  it("handles DST spring-forward gap in America/New_York", () => {
    // 2026-03-08 02:30 does not exist in America/New_York (clocks jump 02:00 -> 03:00)
    const runs = nextRuns("30 2 * * *", {
      from: new Date("2026-03-07T12:00:00Z"),
      timeZone: "America/New_York",
      count: 2,
    });
    // Should skip 2026-03-08 and land on 2026-03-09 02:30 EDT (06:30 UTC) and 2026-03-10 02:30 EDT (06:30 UTC)
    expect(runs.map((d) => d.toISOString())).toEqual([
      "2026-03-09T06:30:00.000Z",
      "2026-03-10T06:30:00.000Z",
    ]);
  });

  it("returns empty array for impossible calendar dates like Feb 31", () => {
    const runs = nextRuns("0 0 31 2 *", {
      from: new Date("2026-01-01T00:00:00Z"),
      timeZone: "UTC",
      count: 3,
      maxSearchDays: 400,
    });
    expect(runs).toEqual([]);
  });

  it("rejects inverted dow=7-5 range, folds dow=7/2 to Sunday only, and rejects offset-only time zones", () => {
    expect(validateSchedule("0 0 * * 7-5").ok).toBe(false);
    const stepSeven = parseSchedule("0 0 * * 7/2");
    expect([...stepSeven.dow]).toEqual([0]);
    expect(isValidTimeZone("+08:00")).toBe(false);
    expect(isValidTimeZone("-05:00")).toBe(false);
    expect(isValidTimeZone("+08")).toBe(false);
    expect(isValidTimeZone("America/New_York")).toBe(true);
  });

  it("fires only once per local wall-clock time during DST fall-back in America/New_York", () => {
    // 2026-11-01 01:30 occurs twice in America/New_York (05:30Z EDT and 06:30Z EST); must trigger once
    const runs = nextRuns("30 1 * * *", {
      from: new Date("2026-11-01T04:00:00Z"),
      timeZone: "America/New_York",
      count: 2,
    });
    expect(runs.map((d) => d.toISOString())).toEqual([
      "2026-11-01T05:30:00.000Z",
      "2026-11-02T06:30:00.000Z",
    ]);
  });

  it("describes common expressions in zh-CN and en", () => {
    expect(describeSchedule("0 3 * * *", "zh-CN")).toBe("每天 03:00 执行");
    expect(describeSchedule("0 3 * * *", "en")).toBe("Daily at 03:00");
    expect(describeSchedule("@hourly", "zh-CN")).toBe("每小时整点执行");
    expect(describeSchedule("30 2 * * 0", "zh-CN")).toBe("每周日 02:30 执行");
    expect(describeSchedule("30 2 * * 0", "en")).toBe("Weekly on Sun at 02:30");
    expect(describeSchedule("*/15 * * * *", "en")).toBe("Every 15 minutes");
    expect(describeSchedule("invalid", "zh-CN")).toBeNull();
  });

  describe("跨仓共享边界向量（AirCLI-CTL TestSharedCrossRepoVectors，e257f339）", () => {
    type SharedVector = {
      readonly name: string;
      readonly expr: string;
      readonly tz: string;
      readonly afterUTC: string;
    } & (
      | { readonly wantUTC: string; readonly expectErr?: undefined }
      | { readonly wantUTC?: undefined; readonly expectErr: "ErrNoMatch" | "ErrInvalidExpr" }
    );

    const vectors: readonly SharedVector[] = [
      { name: "macro_hourly", expr: "@hourly", tz: "UTC", afterUTC: "2026-05-01T10:00:01Z", wantUTC: "2026-05-01T11:00:00Z" },
      { name: "macro_daily", expr: "@daily", tz: "UTC", afterUTC: "2026-05-01T00:00:00Z", wantUTC: "2026-05-02T00:00:00Z" },
      { name: "macro_weekly", expr: "@weekly", tz: "UTC", afterUTC: "2026-05-03T00:00:00Z", wantUTC: "2026-05-10T00:00:00Z" },
      { name: "macro_monthly", expr: "@monthly", tz: "UTC", afterUTC: "2026-01-31T23:59:00Z", wantUTC: "2026-02-01T00:00:00Z" },
      { name: "dom_dow_union_sunday_first", expr: "0 12 15 * 7", tz: "UTC", afterUTC: "2026-01-10T00:00:00Z", wantUTC: "2026-01-11T12:00:00Z" },
      { name: "dom_dow_union_dom_second", expr: "0 12 15 * 7", tz: "UTC", afterUTC: "2026-01-11T12:00:00Z", wantUTC: "2026-01-15T12:00:00Z" },
      { name: "leap_day_feb_29", expr: "0 0 29 FEB *", tz: "UTC", afterUTC: "2026-01-01T00:00:00Z", wantUTC: "2028-02-29T00:00:00Z" },
      { name: "impossible_feb_31", expr: "0 0 31 2 *", tz: "UTC", afterUTC: "2026-01-01T00:00:00Z", expectErr: "ErrNoMatch" },
      // 2026-03-08 01:00 EST；3/8 02:30 不存在，跳到 3/9 02:30 EDT
      { name: "dst_ny_spring_forward_skip_nonexistent", expr: "30 2 * * *", tz: "America/New_York", afterUTC: "2026-03-08T06:00:00Z", wantUTC: "2026-03-09T06:30:00Z" },
      // 2026-11-01 00:00 EDT；首次出现的 01:30 EDT
      { name: "dst_ny_fall_back_first_occurrence", expr: "30 1 * * *", tz: "America/New_York", afterUTC: "2026-11-01T04:00:00Z", wantUTC: "2026-11-01T05:30:00Z" },
      // 2026-11-01 01:30 EDT；重叠时段不重复触发，下一次为 11/2 01:30 EST
      { name: "dst_ny_fall_back_no_double_fire", expr: "30 1 * * *", tz: "America/New_York", afterUTC: "2026-11-01T05:30:00Z", wantUTC: "2026-11-02T06:30:00Z" },
      // 2026-11-01 01:31 EDT（首次 01:30 之后、仍在首次重叠窗口内）；第二次 01:30 EST 不触发
      { name: "dst_ny_fall_back_after_first_in_window", expr: "30 1 * * *", tz: "America/New_York", afterUTC: "2026-11-01T05:31:00Z", wantUTC: "2026-11-02T06:30:00Z" },
      // 2026-11-01 01:15 EST（第二次重叠窗口内）；第二次 01:30 EST 不触发
      { name: "dst_ny_fall_back_second_window_minute", expr: "30 1 * * *", tz: "America/New_York", afterUTC: "2026-11-01T06:15:00Z", wantUTC: "2026-11-02T06:30:00Z" },
      { name: "invalid_empty", expr: "", tz: "UTC", afterUTC: "2026-01-01T00:00:00Z", expectErr: "ErrInvalidExpr" },
      { name: "invalid_macro_yearly", expr: "@yearly", tz: "UTC", afterUTC: "2026-01-01T00:00:00Z", expectErr: "ErrInvalidExpr" },
      { name: "invalid_six_fields", expr: "* * * * * *", tz: "UTC", afterUTC: "2026-01-01T00:00:00Z", expectErr: "ErrInvalidExpr" },
      { name: "invalid_step_zero", expr: "*/0 * * * *", tz: "UTC", afterUTC: "2026-01-01T00:00:00Z", expectErr: "ErrInvalidExpr" },
      { name: "invalid_dow_8", expr: "* * * * 8", tz: "UTC", afterUTC: "2026-01-01T00:00:00Z", expectErr: "ErrInvalidExpr" },
    ];

    const rfc3339 = (d: Date) => d.toISOString().replace(/\.000Z$/, "Z");

    it("锁定 18 组向量的名称、顺序与数量", () => {
      expect(vectors.map((v) => v.name)).toEqual([
        "macro_hourly",
        "macro_daily",
        "macro_weekly",
        "macro_monthly",
        "dom_dow_union_sunday_first",
        "dom_dow_union_dom_second",
        "leap_day_feb_29",
        "impossible_feb_31",
        "dst_ny_spring_forward_skip_nonexistent",
        "dst_ny_fall_back_first_occurrence",
        "dst_ny_fall_back_no_double_fire",
        "dst_ny_fall_back_after_first_in_window",
        "dst_ny_fall_back_second_window_minute",
        "invalid_empty",
        "invalid_macro_yearly",
        "invalid_six_fields",
        "invalid_step_zero",
        "invalid_dow_8",
      ]);
    });

    for (const tc of vectors) {
      it(`${tc.name}: ${JSON.stringify(tc.expr)} @ ${tc.tz} after ${tc.afterUTC}`, () => {
        const after = new Date(tc.afterUTC);
        if (tc.expectErr === "ErrInvalidExpr") {
          expect(validateSchedule(tc.expr).ok).toBe(false);
          expect(() => nextRuns(tc.expr, { from: after, timeZone: tc.tz, count: 1 })).toThrow();
          return;
        }
        expect(validateSchedule(tc.expr).ok).toBe(true);
        const got = nextRuns(tc.expr, { from: after, timeZone: tc.tz, count: 1 });
        if (tc.expectErr === "ErrNoMatch") {
          // 前端以有界搜索后的空结果表达后端 ErrNoMatch
          expect(got).toEqual([]);
          return;
        }
        expect(got.map(rfc3339)).toEqual([tc.wantUTC]);
      });
    }

    it("拒绝与后端 TestParseRejectsInvalid 相同的全部非法表达式矩阵", () => {
      const invalid = [
        "",
        "   ",
        "* * * *",
        "* * * * * *",
        "@reboot",
        "@yearly",
        "60 * * * *",
        "* 24 * * *",
        "* * 0 * *",
        "* * 32 * *",
        "* * * 0 *",
        "* * * 13 *",
        "* * * * 8",
        "*/0 * * * *",
        "5-2 * * * *",
        "1,,2 * * * *",
        "1/2/3 * * * *",
        "abc * * * *",
      ];
      for (const expr of invalid) {
        expect(validateSchedule(expr).ok, expr).toBe(false);
      }
    });
  });
});
