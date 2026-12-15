import { describe, expect, it } from "vitest";
import { daysUntil, formatDateTime, formatRelative } from "./format";

describe("时间格式", () => {
  it("相对时间取最大单位", () => {
    expect(formatRelative("zh-CN", 1000 + 3 * 86400, 1000)).toBe("3天后");
    expect(formatRelative("en", 1000 - 300, 1000)).toBe("5 minutes ago");
  });
  it("剩余天数向下取整", () => {
    expect(daysUntil(86400 * 2 - 1, 0)).toBe(2);
    expect(daysUntil(1, 0)).toBe(1);
    expect(daysUntil(-86400 - 1, 0)).toBe(-1);
  });
  it("日期时间带年份", () => {
    expect(formatDateTime("en", 0)).toMatch(/1970|1969/);
  });
});
