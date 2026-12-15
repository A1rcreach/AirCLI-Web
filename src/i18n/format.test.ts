import { describe, expect, it } from "vitest";
import { daysUntil, formatDateTime, formatDuration, formatRelative } from "./format";

describe("时间格式", () => {
  it("相对时间取最大单位", () => {
    expect(formatRelative("zh-CN", 1000 + 3 * 86400, 1000)).toBe("3天后");
    expect(formatRelative("en", 1000 - 300, 1000)).toBe("5 minutes ago");
  });
  it("剩余天数不足一天按一天", () => {
    expect(daysUntil(86400 * 2 - 1, 0)).toBe(2);
    expect(daysUntil(1, 0)).toBe(1);
    expect(daysUntil(-86400 - 1, 0)).toBe(-1);
  });
  it("日期时间带年份", () => {
    expect(formatDateTime("en", 0)).toMatch(/1970|1969/);
  });
  it("时长取能整除的最大单位", () => {
    expect(formatDuration("zh-CN", 43200)).toBe("12小时");
    expect(formatDuration("en", 90)).toBe("90 seconds");
    expect(formatDuration("en", 600)).toBe("10 minutes");
  });
});
