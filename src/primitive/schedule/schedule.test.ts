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
});
