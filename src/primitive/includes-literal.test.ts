import { describe, expect, it } from "vitest";
import { includesLiteral } from "./includes-literal";

const MODES = ["managed", "watch"] as const;

describe("includesLiteral", () => {
  it("窄化命中的字面量并拒绝非成员与非字符串", () => {
    const raw: unknown = "watch";
    expect(includesLiteral(MODES, raw)).toBe(true);
    if (includesLiteral(MODES, raw)) {
      const narrowed: "managed" | "watch" = raw;
      expect(narrowed).toBe("watch");
    }
    expect(includesLiteral(MODES, "other")).toBe(false);
    expect(includesLiteral(MODES, 123)).toBe(false);
    expect(includesLiteral(MODES, null)).toBe(false);
    expect(includesLiteral(MODES, undefined)).toBe(false);
  });
});
