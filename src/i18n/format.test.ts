import { describe, expect, it } from "vitest";
import { createFormatter, daysUntil, formatBytes, formatDuration } from "./format";
import { unixSeconds } from "../primitive/time";

// 2026-12-15 13:20:05 UTC
const TS = Date.UTC(2026, 11, 15, 13, 20, 5) / 1000;

describe("时间格式", () => {
  it("相对时间取最大单位", () => {
    expect(createFormatter("zh-CN").relative(unixSeconds(1000 + 3 * 86400), unixSeconds(1000))).toBe("3天后");
    expect(createFormatter("en").relative(unixSeconds(1000 - 300), unixSeconds(1000))).toBe("5 minutes ago");
  });
  it("剩余天数不足一天按一天", () => {
    expect(daysUntil(unixSeconds(86400 * 2 - 1), unixSeconds(0))).toBe(2);
    expect(daysUntil(unixSeconds(1), unixSeconds(0))).toBe(1);
    expect(daysUntil(unixSeconds(-86400 - 1), unixSeconds(0))).toBe(-1);
  });
  it("日期时间带年份", () => {
    expect(createFormatter("en").dateTime(unixSeconds(0))).toMatch(/1970|1969/);
  });
  it("时区 UTC：本地风格带 UTC 标记，不随机器时区变", () => {
    const f = createFormatter("en", { zone: "UTC", style: "locale", relative: true });
    expect(f.dateTime(unixSeconds(TS), { seconds: true })).toBe("12/15/2026, 13:20:05 UTC");
    expect(createFormatter("zh-CN", { zone: "UTC", style: "locale", relative: true }).dateTime(unixSeconds(TS))).toBe("2026/12/15 13:20 UTC");
  });
  it("ISO 风格：UTC 以 Z 结尾，秒按需给出", () => {
    const f = createFormatter("zh-CN", { zone: "UTC", style: "iso", relative: true });
    expect(f.dateTime(unixSeconds(TS), { seconds: true })).toBe("2026-12-15T13:20:05Z");
    expect(f.dateTime(unixSeconds(TS))).toBe("2026-12-15T13:20Z");
  });
  it("ISO 风格：本地时区带偏移", () => {
    const text = createFormatter("en", { zone: "local", style: "iso", relative: true }).dateTime(unixSeconds(TS), { seconds: true });
    expect(text).toMatch(/^2026-12-1[56]T\d{2}:\d{2}:05[+-]\d{2}:\d{2}$/);
    expect(new Date(text).getTime()).toBe(TS * 1000);
  });
  it("时长取最大的两个非零单位：中文「N 天 / 小时 / 分钟 / 秒」，英文简写", () => {
    expect(formatDuration("zh-CN", 43200)).toBe("12 小时");
    expect(formatDuration("zh-CN", 90)).toBe("1 分钟 30 秒");
    expect(formatDuration("zh-CN", 45)).toBe("45 秒");
    expect(formatDuration("zh-CN", 93_784)).toBe("1 天 2 小时");
    expect(formatDuration("zh-CN", 86_460)).toBe("1 天 1 分钟");
    expect(formatDuration("zh-CN", 0)).toBe("0 秒");
    expect(formatDuration("en", 90)).toBe("1m 30s");
    expect(formatDuration("en", 600)).toBe("10m");
    expect(formatDuration("en", 93_784)).toBe("1d 2h");
    expect(formatDuration("en", 312.9)).toBe("5m 12s");
    expect(formatDuration("en", -5)).toBe("0s");
  });

  it("字节量按 ui.byte_unit：iec 1024 进位，si 1000 进位", () => {
    expect(formatBytes("en", 512, "iec")).toBe("512 B");
    expect(formatBytes("en", 64 * 1048576, "iec")).toBe("64 MiB");
    expect(formatBytes("en", 1536, "iec")).toBe("1.5 KiB");
    expect(formatBytes("en", 1_500_000, "si")).toBe("1.5 MB");
  });
});
