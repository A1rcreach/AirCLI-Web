import { describe, expect, it } from "vitest";
import { mouseToInput, wheelToArrows, type MouseLike } from ".";

const ev = (e: Partial<MouseLike>): MouseLike => ({ kind: "down", button: 0, col: 4, row: 2, shiftKey: false, altKey: false, ctrlKey: false, ...e });
const sgr = (mouse: 0 | 1000 | 1002 | 1003) => ({ mouse, mouseSgr: true });

describe("鼠标上报", () => {
  it("SGR 编码：按下 M、松开 m，坐标从 1 起，修饰键加进键码", () => {
    expect(mouseToInput(ev({}), sgr(1000))).toBe("\x1b[<0;5;3M");
    expect(mouseToInput(ev({ kind: "up", button: 2 }), sgr(1000))).toBe("\x1b[<2;5;3m");
    expect(mouseToInput(ev({ shiftKey: true, ctrlKey: true, altKey: true }), sgr(1000))).toBe("\x1b[<28;5;3M");
  });

  it("滚轮：64 向上、65 向下", () => {
    expect(mouseToInput(ev({ kind: "wheel", button: null, wheel: "up" }), sgr(1000))).toBe("\x1b[<64;5;3M");
    expect(mouseToInput(ev({ kind: "wheel", button: null, wheel: "down" }), sgr(1002))).toBe("\x1b[<65;5;3M");
  });

  it("移动：1002 只报按住拖动，1003 全报（没按键是 35），1000 不报", () => {
    expect(mouseToInput(ev({ kind: "move" }), sgr(1002))).toBe("\x1b[<32;5;3M");
    expect(mouseToInput(ev({ kind: "move", button: null }), sgr(1002))).toBeNull();
    expect(mouseToInput(ev({ kind: "move", button: null }), sgr(1003))).toBe("\x1b[<35;5;3M");
    expect(mouseToInput(ev({ kind: "move" }), sgr(1000))).toBeNull();
  });

  it("程序没开上报、或没开 SGR 编码时不上报", () => {
    expect(mouseToInput(ev({}), sgr(0))).toBeNull();
    expect(mouseToInput(ev({}), { mouse: 1000, mouseSgr: false })).toBeNull();
  });

  it("滚轮转方向键：每格三下，跟随应用光标键模式", () => {
    expect(wheelToArrows("up", false)).toBe("\x1b[A\x1b[A\x1b[A");
    expect(wheelToArrows("down", true)).toBe("\x1bOB\x1bOB\x1bOB");
  });
});
