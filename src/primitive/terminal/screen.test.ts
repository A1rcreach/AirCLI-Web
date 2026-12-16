import { describe, expect, it } from "vitest";
import { createScreen, spansOf, writeScreen, type TermScreen } from ".";

const text = (s: TermScreen) => s.lines.map((l) => l.map((c) => c.ch).join("").trimEnd());

describe("终端屏幕模型", () => {
  it("可打印字符、CR、LF、BS、TAB；满行自动换行", () => {
    let s = createScreen(10, 3);
    s = writeScreen(s, "hello\r\nab\bc\tX");
    expect(text(s)).toEqual(["hello", "ac      X", ""]);
    s = writeScreen(createScreen(4, 2), "abcdef");
    expect(text(s)).toEqual(["abcd", "ef"]);
    expect(s.cursor).toEqual({ row: 1, col: 2 });
  });

  it("LF 只下移不回行首（与 xterm 一致）", () => {
    expect(text(writeScreen(createScreen(5, 2), "1\n2"))).toEqual(["1", " 2"]);
  });

  it("滚出屏幕的行进回滚区，回滚区有上限", () => {
    const s = writeScreen(createScreen(5, 2, 1), "1\r\n2\r\n3\r\n4");
    expect(text(s)).toEqual(["2", "3", "4"]);
  });

  it("SGR：颜色与粗体；同一样式的相邻字符合成一段，重置回默认", () => {
    const s = writeScreen(createScreen(20, 1), "\x1b[1;32mok\x1b[0m done \x1b[38;5;208mX\x1b[38;2;255;0;16mY");
    const spans = spansOf(s.lines[0] ?? []);
    expect(spans.map((x) => x.text)).toEqual(["ok", " done ", "X", "Y"]);
    expect(spans[0]?.style).toMatchObject({ bold: true, fg: 2 });
    expect(spans[1]?.style).toMatchObject({ bold: false, fg: null });
    expect(spans[2]?.style.fg).toBe(208);
    expect(spans[3]?.style.fg).toBe("#ff0010");
  });

  it("光标移动与擦除；OSC 标题被丢弃", () => {
    let s = writeScreen(createScreen(10, 3), "\x1b]0;title\x07abcdef\x1b[3D\x1b[K");
    expect(text(s)).toEqual(["abc", "", ""]);
    s = writeScreen(s, "\x1b[2;4Hx\x1b[H\x1b[2J");
    expect(text(s)).toEqual(["", "", ""]);
    expect(s.cursor).toEqual({ row: 0, col: 0 });
  });

  it("跨两次写入的半截转义序列接着解析", () => {
    let s = writeScreen(createScreen(10, 1), "a\x1b[3");
    expect(s.pending).toBe("\x1b[3");
    s = writeScreen(s, "1mb");
    expect(text(s)).toEqual(["ab"]);
    expect(spansOf(s.lines[0] ?? [])[1]?.style.fg).toBe(1);
  });
});
