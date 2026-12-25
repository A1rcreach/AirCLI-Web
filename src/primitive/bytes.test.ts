import { describe, expect, it } from "vitest";
import { formatByteRate, formatGiB, formatOptionalByteRate, formatOptionalGiB, splitByteRate } from "./bytes";

describe("primitive/bytes", () => {
  it("splitByteRate 与 formatByteRate 按 1024 进制分档并安全处理零与非有限值", () => {
    expect(splitByteRate(0)).toEqual({ value: 0, decimals: 0, unit: "B/s" });
    expect(splitByteRate(-10)).toEqual({ value: 0, decimals: 0, unit: "B/s" });
    expect(splitByteRate(Number.NaN)).toEqual({ value: 0, decimals: 0, unit: "B/s" });
    expect(formatByteRate(512)).toBe("512 B/s");
    expect(formatByteRate(1536)).toBe("1.5 KB/s");
    expect(formatByteRate(2.5 * 1024 * 1024)).toBe("2.50 MB/s");
    expect(formatByteRate(3 * 1024 * 1024 * 1024)).toBe("3.00 GB/s");
  });

  it("formatOptionalByteRate 对空值返回破折号", () => {
    expect(formatOptionalByteRate(null)).toBe("—");
    expect(formatOptionalByteRate(undefined)).toBe("—");
    expect(formatOptionalByteRate(Number.POSITIVE_INFINITY)).toBe("—");
    expect(formatOptionalByteRate(0)).toBe("0 B/s");
  });

  it("formatGiB 与 formatOptionalGiB 支持自适应与固定小数位", () => {
    const GIB = 1024 ** 3;
    expect(formatGiB(12.34 * GIB, 1)).toBe("12.3 GiB");
    expect(formatGiB(12.34 * GIB, 2)).toBe("12.34 GiB");
    expect(formatGiB(120 * GIB)).toBe("120 GiB");
    expect(formatOptionalGiB(null)).toBe("—");
    expect(formatOptionalGiB(0)).toBe("0 GiB");
    expect(formatOptionalGiB(8.5 * GIB)).toBe("8.5 GiB");
  });
});
