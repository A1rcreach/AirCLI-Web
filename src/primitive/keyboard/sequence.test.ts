import { describe, expect, it } from "vitest";
import { createSequenceMatcher, findProblems, parseBinding } from "./sequence";

const ctx = { targets: new Set(["services", "audit"]), reserved: new Set(["escape"]) };

describe("按键序列", () => {
  it("解析与语法", () => {
    expect(parseBinding("g s=services")).toEqual({ keys: ["g", "s"], target: "services" });
    expect(parseBinding("ctrl+k=services")).toBeNull();
    expect(parseBinding("g s")).toBeNull();
  });
  it("冲突：重复、前缀、目标不存在", () => {
    expect(findProblems(["g s=services", "g s=audit"], ctx)).toEqual(["duplicate", "duplicate"]);
    expect(findProblems(["g=services", "g a=audit"], ctx)).toEqual(["prefix", "prefix"]);
    expect(findProblems(["g x=nope", "bad"], ctx)).toEqual(["unknown-target", "syntax"]);
    expect(findProblems(["g s=services", "g a=audit"], ctx)).toEqual([null, null]);
  });
  it("逐键匹配与超时", () => {
    const m = createSequenceMatcher([{ keys: ["g", "s"], target: "services" }], 1000);
    expect(m.feed("g", 0)).toBeNull();
    expect(m.feed("s", 500)).toBe("services");
    expect(m.feed("g", 600)).toBeNull();
    expect(m.feed("s", 2000)).toBeNull();
  });
});
