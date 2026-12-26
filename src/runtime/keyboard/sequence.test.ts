import { describe, expect, it, vi } from "vitest";
import { findProblems, keyOf, parseBinding } from "./sequence";
import { ShortcutDispatcher } from "./dispatcher";

const ctx = { targets: new Set(["services", "audit"]), taken: ["mod+k", "mod+\\"] };

describe("按键序列", () => {
  it("解析与语法", () => {
    expect(parseBinding("g s=services")).toEqual({ keys: ["g", "s"], target: "services" });
    expect(parseBinding("ctrl+k=services")).toBeNull();
    expect(parseBinding("g s")).toBeNull();
  });
  it("冲突：重复、前缀、与已登记绑定冲突、目标不存在", () => {
    expect(findProblems(["g s=services", "g s=audit"], ctx)).toEqual(["duplicate", "duplicate"]);
    expect(findProblems(["g=services", "g a=audit"], ctx)).toEqual(["prefix", "prefix"]);
    expect(findProblems(["g s=services"], { ...ctx, taken: ["g"] })).toEqual(["taken"]);
    expect(findProblems(["g x=nope", "bad"], ctx)).toEqual(["unknown-target", "syntax"]);
    expect(findProblems(["g s=services", "g a=audit"], ctx)).toEqual([null, null]);
  });
  it("事件归一", () => {
    expect(keyOf({ key: "K", ctrlKey: true, metaKey: false, altKey: false, shiftKey: true })).toBe("mod+k");
    expect(keyOf({ key: "g", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false })).toBe("g");
    expect(keyOf({ key: "Enter", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false })).toBeNull();
  });
});

describe("唯一分发器", () => {
  it("组合键与序列都在这里分发；序列超时清空；输入控件里不触发序列", () => {
    const d = new ShortcutDispatcher();
    const palette = vi.fn();
    const go = vi.fn();
    d.register({ id: "palette", keys: "mod+k", run: palette });
    d.register({ id: "go-services", keys: "g s", run: go });
    expect(d.handle("mod+k", { inEditable: true, now: 0 })).toBe(true);
    expect(palette).toHaveBeenCalledTimes(1);
    d.handle("g", { inEditable: false, now: 10 });
    expect(d.handle("s", { inEditable: false, now: 500 })).toBe(true);
    expect(go).toHaveBeenCalledTimes(1);
    d.handle("g", { inEditable: false, now: 1000 });
    d.handle("s", { inEditable: false, now: 5000 });
    expect(go).toHaveBeenCalledTimes(1);
    d.handle("g", { inEditable: true, now: 6000 });
    d.handle("s", { inEditable: true, now: 6100 });
    expect(go).toHaveBeenCalledTimes(1);
  });
  it("注销后不再触发，登记表可读", () => {
    const d = new ShortcutDispatcher();
    const off = d.register({ id: "a", keys: "mod+.", run: () => undefined });
    expect(d.list().map((b) => b.keys)).toEqual(["mod+."]);
    off();
    expect(d.list()).toEqual([]);
  });
});
