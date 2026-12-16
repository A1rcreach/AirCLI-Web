import { describe, expect, it } from "vitest";
import { createScreen, resizeScreen, spansOf, writeScreen, type TermScreen } from ".";
import { screenText } from "./testing";

const w = (cols: number, rows: number, data: string): TermScreen => writeScreen(createScreen(cols, rows), data);
const all = (s: TermScreen) => s.lines.map((l) => l.map((c) => c.ch).join("").trimEnd());

describe("终端屏幕模型：基本输出", () => {
  it("可打印字符、CR、LF、BS、TAB；满行自动换行", () => {
    expect(screenText(w(10, 3, "hello\r\nab\bc\tX"))).toEqual(["hello", "ac      X", ""]);
    const s = w(4, 2, "abcdef");
    expect(screenText(s)).toEqual(["abcd", "ef"]);
    expect(s.cursor).toEqual({ row: 1, col: 2, wrap: false });
  });

  it("LF 只下移不回行首（与 xterm 一致）；换行模式 LNM 下同时回车", () => {
    expect(screenText(w(5, 2, "1\n2"))).toEqual(["1", " 2"]);
    expect(screenText(w(5, 2, "\x1b[20h1\n2"))).toEqual(["1", "2"]);
  });

  it("写满一行后光标停在最后一列并标记待换行；下一个字符才换行，CR、BS 与光标移动取消待换行", () => {
    let s = w(5, 2, "abcde");
    expect(s.cursor).toEqual({ row: 0, col: 4, wrap: true });
    s = writeScreen(s, "f");
    expect(screenText(s)).toEqual(["abcde", "f"]);
    // 擦除擦掉光标所在格（最后一列的 e），但不取消待换行（tmux 同）：后面的 f 仍先换行
    expect(screenText(w(5, 2, "abcde\x1b[Kf"))).toEqual(["abcd", "f"]);
    expect(w(5, 2, "abcde\b").cursor).toEqual({ row: 0, col: 3, wrap: false });
    expect(w(5, 2, "abcde\r").cursor).toEqual({ row: 0, col: 0, wrap: false });
  });

  it("滚出屏幕的行进回滚区，回滚区有上限", () => {
    const s = writeScreen(createScreen(5, 2, 1), "1\r\n2\r\n3\r\n4");
    expect(all(s)).toEqual(["2", "3", "4"]);
  });

  it("宽字符占两格、满行放不下就换行；组合字符并入前一格；盖掉半个宽字符时另半个变空格", () => {
    let s = w(6, 2, "中a");
    expect(s.lines[0]?.map((c) => c.ch)).toEqual(["中", "", "a"]);
    expect(s.lines[0]?.[0]?.wide).toBe(true);
    expect(s.cursor.col).toBe(3);
    expect(screenText(w(3, 2, "ab中"))).toEqual(["ab", "中"]);
    s = w(6, 1, "e\u0301x");
    expect(s.lines[0]?.map((c) => c.ch)).toEqual(["e\u0301", "x"]);
    expect(screenText(w(6, 1, "中\x1b[1Gx"))).toEqual(["x"]);
    expect(screenText(w(6, 1, "中\x1b[2Gx"))).toEqual([" x"]);
    expect(spansOf(w(6, 1, "a中b").lines[0] ?? []).map((x) => [x.text, Boolean(x.wide)])).toEqual([["a", false], ["中", true], ["b", false]]);
  });

  it("跨两次写入的半截转义序列接着解析；半个 UTF-16 代理对不会出事", () => {
    let s = writeScreen(createScreen(10, 1), "a\x1b[3");
    expect(s.pending).toBe("\x1b[3");
    s = writeScreen(s, "1mb");
    expect(screenText(s)).toEqual(["ab"]);
    expect(spansOf(s.lines[0] ?? [])[1]?.style.fg).toBe(1);
    expect(writeScreen(createScreen(10, 1), "\x1b").pending).toBe("\x1b");
    expect(writeScreen(createScreen(10, 1), "\x1b]0;ti").pending).toBe("\x1b]0;ti");
  });
});

describe("终端屏幕模型：改大小", () => {
  it("主屏：内容保留，光标停在原来那一行；变矮时上面的行进回滚区", () => {
    let s = w(10, 4, "a\r\nb\r\nc");
    s = resizeScreen(s, 20, 2);
    expect(all(s)).toEqual(["a", "b", "c"]);
    expect([s.cols, s.rows, s.cursor.row, s.cursor.col]).toEqual([20, 2, 1, 1]);
    s = resizeScreen(s, 20, 5);
    expect(s.lines.length).toBe(5);
    expect(s.cursor.row).toBe(2);
  });

  it("备用屏与主屏一起改；滚动区域回到整屏；列变少时长行被截断", () => {
    let s = w(10, 4, "keep\x1b[?1049h\x1b[2;3rvim");
    expect(s.top).toBe(1);
    s = resizeScreen(s, 6, 6);
    expect([s.alt, s.top, s.bottom, s.lines.length, s.other.lines.length]).toEqual([true, 0, 5, 6, 6]);
    s = writeScreen(s, "\x1b[?1049l");
    expect(screenText(s)[0]).toBe("keep");
    expect(screenText(resizeScreen(w(10, 1, "abcdefghij"), 4, 1))).toEqual(["abcd"]);
  });
});
