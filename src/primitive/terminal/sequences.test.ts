import { describe, expect, it } from "vitest";
import { createScreen, writeScreen, type TermScreen } from ".";
import { screenText } from "./testing";

const w = (cols: number, rows: number, data: string): TermScreen => writeScreen(createScreen(cols, rows), data);
const at = (s: TermScreen) => [s.cursor.row, s.cursor.col];
/** 5 行，内容 1–5 */
const five = "1\r\n2\r\n3\r\n4\r\n5";
const cell = (s: TermScreen, r: number, c: number) => s.lines[s.lines.length - s.rows + r]?.[c];

describe("光标移动", () => {
  it.each([
    ["CUP H", "\x1b[3;4H", [2, 3]],
    ["HVP f", "\x1b[2;3f", [1, 2]],
    ["CUU A 到顶停住", "\x1b[3;4H\x1b[9A", [0, 3]],
    ["CUD B 到底停住", "\x1b[3;4H\x1b[9B\x1b[2C", [4, 5]],
    ["CUF C", "\x1b[3;4H\x1b[2C", [2, 5]],
    ["CUB D", "\x1b[3;4H\x1b[2D", [2, 1]],
    ["CNL E", "\x1b[3;4H\x1b[E", [3, 0]],
    ["CPL F", "\x1b[3;4H\x1b[2F", [0, 0]],
    ["CHA G", "\x1b[3;4H\x1b[7G", [2, 6]],
    ["HPA `", "\x1b[5`", [0, 4]],
    ["HPR a", "\x1b[2a", [0, 2]],
    ["VPA d", "\x1b[4d", [3, 0]],
    ["VPR e", "\x1b[2e", [2, 0]],
    ["缺省参数与 0 都当 1", "\x1b[2;2H\x1b[0A\x1b[C", [0, 2]],
    ["超出屏幕的定位夹到边", "\x1b[99;99H", [4, 9]],
  ])("%s", (_name, data, pos) => {
    expect(at(w(10, 5, data as string))).toEqual(pos);
  });

  it("保存与恢复光标：ESC 7 / 8 与 CSI s / u，连样式一起存", () => {
    let s = w(10, 5, "\x1b[2;3H\x1b[31m\x1b7\x1b[H\x1b[0m\x1b8x");
    expect(at(s)).toEqual([1, 3]);
    expect(cell(s, 1, 2)?.style.fg).toBe(1);
    s = w(10, 5, "\x1b[3;5H\x1b[s\x1b[H\x1b[u");
    expect(at(s)).toEqual([2, 4]);
    expect(at(w(10, 5, "\x1b[3;5H\x1b8"))).toEqual([0, 0]);
  });

  it("制表位：缺省每 8 列；HTS 设、TBC 清（0 当前、3 全部）；CHT 向前、CBT 向后", () => {
    expect(at(w(40, 2, "\t"))).toEqual([0, 8]);
    expect(at(w(40, 2, "\x1b[2I"))).toEqual([0, 16]);
    expect(at(w(40, 2, "\x1b[30G\x1b[Z"))).toEqual([0, 24]);
    expect(at(w(40, 2, "\x1b[1;5H\x1bH\r\t"))).toEqual([0, 4]);
    expect(at(w(40, 2, "\x1b[1;9H\x1b[g\r\t"))).toEqual([0, 16]);
    expect(at(w(40, 2, "\x1b[3g\t"))).toEqual([0, 39]);
  });

  it("IND、NEL、RI", () => {
    expect(screenText(w(5, 3, "a\x1bDb\x1bEc"))).toEqual(["a", " b", "c"]);
    expect(screenText(w(5, 3, "1\r\n2\r\n3\x1b[1;1H\x1bM"))).toEqual(["", "1", "2"]);
  });
});

describe("擦除、插入、删除", () => {
  const grid = "aaaaaa\r\nbbbbbb\r\ncccccc";
  const pos = "\x1b[2;3H";
  it.each([
    ["ED 0：光标到屏幕末尾", "\x1b[J", ["aaaaaa", "bb", ""]],
    ["ED 1：屏幕开头到光标（含）", "\x1b[1J", ["", "   bbb", "cccccc"]],
    ["ED 2：整屏", "\x1b[2J", ["", "", ""]],
    ["EL 0：光标到行尾", "\x1b[K", ["aaaaaa", "bb", "cccccc"]],
    ["EL 1：行首到光标（含）", "\x1b[1K", ["aaaaaa", "   bbb", "cccccc"]],
    ["EL 2：整行", "\x1b[2K", ["aaaaaa", "", "cccccc"]],
    ["ECH：擦 n 个不移动后面的", "\x1b[2X", ["aaaaaa", "bb  bb", "cccccc"]],
    ["ICH：插入空格，行尾挤出去", "\x1b[2@", ["aaaaaa", "bb  bb", "cccccc"]],
    ["DCH：删字符，后面的左移", "\x1b[2P", ["aaaaaa", "bbbb", "cccccc"]],
  ])("%s", (_name, seq, expected) => {
    expect(screenText(w(6, 3, grid + pos + seq))).toEqual(expected);
  });

  it("ED 3 连回滚区一起清；ED 2 不动回滚区", () => {
    const s = w(5, 2, "1\r\n2\r\n3\r\n4");
    expect(s.lines.length).toBe(4);
    expect(writeScreen(s, "\x1b[2J").lines.length).toBe(4);
    expect(writeScreen(s, "\x1b[3J").lines.length).toBe(2);
  });

  it("擦除带当前背景色（BCE）：设了背景色就填满到行尾，没设就只是截断", () => {
    const s = w(6, 2, "ab\x1b[44m\x1b[K");
    expect(s.lines[0]?.length).toBe(6);
    expect(s.lines[0]?.[5]?.style.bg).toBe(4);
    expect(s.lines[0]?.[0]?.style.bg).toBeNull();
    expect(w(6, 2, "ab\x1b[K").lines[0]?.length).toBe(2);
    const filled = w(6, 2, "\x1b[44m\x1b[2J");
    expect(cell(filled, 1, 5)?.style.bg).toBe(4);
  });

  it("IL / DL：在光标行插入或删除整行，区域外的行不动、光标回到行首", () => {
    expect(screenText(w(4, 5, five + "\x1b[2;3H\x1b[L"))).toEqual(["1", "", "2", "3", "4"]);
    expect(screenText(w(4, 5, five + "\x1b[2;3H\x1b[2M"))).toEqual(["1", "4", "5", "", ""]);
    expect(at(w(4, 5, five + "\x1b[2;3H\x1b[L"))).toEqual([1, 0]);
    expect(screenText(w(4, 5, five + "\x1b[2;4r\x1b[2;1H\x1b[L"))).toEqual(["1", "", "2", "3", "5"]);
    expect(screenText(w(4, 5, five + "\x1b[2;4r\x1b[1;1H\x1b[L"))).toEqual(["1", "2", "3", "4", "5"]);
  });
});

describe("滚动区域", () => {
  it("DECSTBM：区域内换行只滚区域，区域外的行与回滚区不动；设定后光标回原点", () => {
    const s = w(4, 5, five + "\x1b[2;4r");
    expect([s.top, s.bottom]).toEqual([1, 3]);
    expect(at(s)).toEqual([0, 0]);
    const scrolled = writeScreen(s, "\x1b[4;1Hx\r\n");
    expect(screenText(scrolled)).toEqual(["1", "3", "x", "", "5"]);
    expect(scrolled.lines.length).toBe(5);
  });

  it("RI 在区域顶行时区域向下滚；SU / SD 滚区域", () => {
    expect(screenText(w(4, 5, five + "\x1b[2;4r\x1b[2;1H\x1bM"))).toEqual(["1", "", "2", "3", "5"]);
    expect(screenText(w(4, 5, five + "\x1b[2;4r\x1b[S"))).toEqual(["1", "3", "4", "", "5"]);
    expect(screenText(w(4, 5, five + "\x1b[2;4r\x1b[2T"))).toEqual(["1", "", "", "2", "5"]);
    expect(screenText(w(4, 5, five + "\x1b[2S"))).toEqual(["3", "4", "5", "", ""]);
  });

  it("区域下面的行：LF 不滚区域；CUU 在区域外面（上方）夹到屏幕顶，在区域里或下方夹到区域顶", () => {
    expect(screenText(w(4, 5, five + "\x1b[2;3r\x1b[5;1H\n"))).toEqual(["1", "2", "3", "4", "5"]);
    expect(at(w(4, 5, "\x1b[2;3r\x1b[5;1H\x1b[9A"))).toEqual([1, 0]);
    expect(at(w(4, 5, "\x1b[2;3r\x1b[2;1H\x1b[9A"))).toEqual([1, 0]);
    expect(at(w(4, 5, "\x1b[3;4r\x1b[1;1H\x1b[9B"))).toEqual([3, 0]);
    expect(at(w(4, 5, "\x1b[2;3r\x1b[5;1H\x1b[9B"))).toEqual([4, 0]);
  });

  it("DECSTBM 上下相等或颠倒时忽略；不带参数恢复整屏", () => {
    expect([w(4, 5, "\x1b[3;3r").top, w(4, 5, "\x1b[4;2r").bottom]).toEqual([0, 4]);
    const s = w(4, 5, "\x1b[2;3r\x1b[r");
    expect([s.top, s.bottom]).toEqual([0, 4]);
  });

  it("原点模式（DECOM）：定位与光标位置报告相对区域", () => {
    const s = w(6, 5, "\x1b[2;4r\x1b[?6h\x1b[1;1Hx\x1b[2;1Hy\x1b[9;1Hz\x1b[6n");
    expect(screenText(s)).toEqual(["", "x", "y", "z", ""]);
    expect(s.reply).toBe("\x1b[3;2R");
  });
});

describe("SGR", () => {
  const style = (seq: string) => w(20, 1, seq + "x").lines[0]?.[0]?.style;
  it("属性的开与关：粗、暗、斜、下划线、反显、隐藏、删除线", () => {
    expect(style("\x1b[1;2;3;4;7;8;9m")).toMatchObject({ bold: true, dim: true, italic: true, underline: true, inverse: true, hidden: true, strike: true });
    expect(style("\x1b[1;2;3;4;7;8;9;22;23;24;27;28;29m")).toMatchObject({ bold: false, dim: false, italic: false, underline: false, inverse: false, hidden: false, strike: false });
    expect(style("\x1b[4:0m")?.underline).toBe(false);
    expect(style("\x1b[4:3m")?.underline).toBe(true);
    expect(style("\x1b[21m")?.underline).toBe(true);
  });

  it("16 色（含亮色）、256 色、真彩色，分号与冒号两种写法；39 / 49 回默认", () => {
    expect(style("\x1b[31;42m")).toMatchObject({ fg: 1, bg: 2 });
    expect(style("\x1b[91;102m")).toMatchObject({ fg: 9, bg: 10 });
    expect(style("\x1b[38;5;208;48;5;27m")).toMatchObject({ fg: 208, bg: 27 });
    expect(style("\x1b[38;2;255;120;40;48;2;1;2;3m")).toMatchObject({ fg: "#ff7828", bg: "#010203" });
    expect(style("\x1b[38:5:200m")?.fg).toBe(200);
    expect(style("\x1b[38:2::10:200:90m")?.fg).toBe("#0ac85a");
    expect(style("\x1b[48:2:1:2:3m")?.bg).toBe("#010203");
    expect(style("\x1b[31;42;39;49m")).toMatchObject({ fg: null, bg: null });
    expect(style("\x1b[38;5;999m")?.fg).toBe(255);
  });

  it("下划线颜色（58）的参数被吃掉，不会当成别的 SGR；空参数与 0 重置", () => {
    expect(style("\x1b[58;5;1;31m")).toMatchObject({ fg: 1 });
    expect(style("\x1b[58:2::1:2:3;32m")).toMatchObject({ fg: 2 });
    expect(style("\x1b[1;31m\x1b[m")).toMatchObject({ bold: false, fg: null });
    expect(style("\x1b[1;;31m")).toMatchObject({ bold: false, fg: 1 });
  });

  it("相邻同样式的字符共用样式对象", () => {
    const s = w(6, 1, "\x1b[1mab\x1b[1mc");
    expect(s.lines[0]?.[0]?.style).toBe(s.lines[0]?.[2]?.style);
  });
});

describe("字符集", () => {
  it("ESC ( 0 切到画线字符集，ESC ( B 切回；SO / SI 在 G1 与 G0 之间换", () => {
    expect(screenText(w(10, 1, "\x1b(0lqk\x1b(Bq"))).toEqual(["┌─┐q"]);
    expect(screenText(w(10, 1, "\x1b)0q\x0eq\x0fq"))).toEqual(["q─q"]);
    expect(screenText(w(10, 1, "\x1b(0x\x1b(0m\x1b(0j"))).toEqual(["│└┘"]);
  });
});

describe("模式", () => {
  it("自动换行 7 关了以后在行尾覆盖最后一格；插入模式 4 把后面的字符推开", () => {
    expect(screenText(w(4, 2, "\x1b[?7labcdef"))).toEqual(["abcf", ""]);
    expect(screenText(w(6, 1, "abc\r\x1b[4hX\x1b[4lY"))).toEqual(["XYbc"]);
    expect(screenText(w(4, 1, "abcd\r\x1b[4hX"))).toEqual(["Xabc"]);
  });

  it("应用光标键、括号粘贴、光标可见、焦点事件、鼠标与 SGR 编码：开与关", () => {
    const on = w(10, 2, "\x1b[?1h\x1b[?2004h\x1b[?25l\x1b[?1004h\x1b[?1002h\x1b[?1006h\x1b=");
    expect(on.modes).toMatchObject({ appCursor: true, bracketedPaste: true, cursorVisible: false, focusReporting: true, mouse: 1002, mouseSgr: true, appKeypad: true });
    const off = writeScreen(on, "\x1b[?1l\x1b[?2004l\x1b[?25h\x1b[?1004l\x1b[?1002l\x1b[?1006l\x1b>");
    expect(off.modes).toMatchObject({ appCursor: false, bracketedPaste: false, cursorVisible: true, focusReporting: false, mouse: 0, mouseSgr: false, appKeypad: false });
    expect(writeScreen(on, "\x1b[?1000l").modes.mouse).toBe(1002);
    expect(w(10, 2, "\x1b[?1000;1006h").modes).toMatchObject({ mouse: 1000, mouseSgr: true });
  });

  it("光标形状 DECSCUSR", () => {
    expect([w(5, 1, "\x1b[5 q").cursorShape, w(5, 1, "\x1b[3 q").cursorShape, w(5, 1, "\x1b[2 q").cursorShape, w(5, 1, "\x1b[5 q\x1b[0 q").cursorShape]).toEqual(["bar", "underline", "block", "block"]);
  });

  it("CSI b 重复上一个字符；DECALN 填满 E", () => {
    expect(screenText(w(10, 1, "a\x1b[3b"))).toEqual(["aaaa"]);
    expect(screenText(w(3, 2, "\x1b#8"))).toEqual(["EEE", "EEE"]);
  });

  it("软复位（CSI ! p）与完全复位（ESC c）", () => {
    const dirty = "\x1b[2;4r\x1b[?6h\x1b[?7l\x1b[4h\x1b[31m\x1b[?1h";
    const soft = w(6, 5, "keep" + dirty + "\x1b[!p");
    expect(soft.modes).toMatchObject({ origin: false, autowrap: true, insert: false, appCursor: false });
    expect([soft.top, soft.bottom, soft.style.fg]).toEqual([0, 4, null]);
    expect(screenText(soft)[0]).toBe("keep");
    const hard = w(6, 5, "keep\x1b[?1049hx" + dirty + "\x1bc");
    expect([hard.alt, hard.modes.appCursor, hard.top, hard.bottom]).toEqual([false, false, 0, 4]);
    expect(screenText(hard)).toEqual(["", "", "", "", ""]);
  });
});

describe("备用屏", () => {
  it("1049：保存光标、切到空白备用屏；离开时回到主屏原样并恢复光标", () => {
    let s = w(10, 3, "main\r\nline2\x1b[?1049h");
    expect([s.alt, at(s)]).toEqual([true, [0, 0]]);
    expect(screenText(s)).toEqual(["", "", ""]);
    s = writeScreen(s, "\x1b[2;3Hvim\x1b[?1049l");
    expect(s.alt).toBe(false);
    expect(screenText(s)).toEqual(["main", "line2", ""]);
    expect(at(s)).toEqual([1, 5]);
  });

  it("备用屏没有回滚区，主屏的回滚区在里面不受影响", () => {
    let s = w(5, 2, "1\r\n2\r\n3\x1b[?1049h");
    expect(s.other.lines.length).toBe(3);
    s = writeScreen(s, "a\r\nb\r\nc\r\nd\r\ne");
    expect(s.lines.length).toBe(2);
    s = writeScreen(s, "\x1b[?1049l");
    expect(s.lines.length).toBe(3);
    expect(screenText(s)).toEqual(["2", "3"]);
  });

  it("再次进入 1049 又是空白；47 不清屏、不存光标；1047 离开时清备用屏", () => {
    let s = w(6, 2, "\x1b[?1049hx\x1b[?1049l\x1b[?1049h");
    expect(screenText(s)).toEqual(["", ""]);
    s = w(6, 2, "m\x1b[?47hx\x1b[?47l\x1b[?47h");
    expect(screenText(s)).toEqual(["x", ""]);
    s = w(6, 2, "\x1b[?1047hx\x1b[?1047l\x1b[?1047h");
    expect(screenText(s)).toEqual(["", ""]);
    expect(w(6, 2, "ab\x1b[?1048h\x1b[2;4H\x1b[?1048l").cursor).toMatchObject({ row: 0, col: 2 });
  });

  it("重复进入或离开不会乱；备用屏里的滚动区域离开后失效", () => {
    const s = w(6, 4, "\x1b[?1049h\x1b[?1049h\x1b[2;3r\x1b[?1049l\x1b[?1049l");
    expect([s.alt, s.top, s.bottom]).toEqual([false, 0, 3]);
  });
});

describe("查询与回答", () => {
  it("设备属性、状态、光标位置、窗口大小、版本", () => {
    expect(w(80, 24, "\x1b[c").reply).toBe("\x1b[?62;22c");
    expect(w(80, 24, "\x1b[>c").reply).toBe("\x1b[>0;276;0c");
    expect(w(80, 24, "\x1b[5n").reply).toBe("\x1b[0n");
    expect(w(80, 24, "\x1b[3;5H\x1b[6n").reply).toBe("\x1b[3;5R");
    expect(w(80, 24, "\x1b[3;5H\x1b[?6n").reply).toBe("\x1b[?3;5R");
    expect(w(80, 24, "\x1b[18t").reply).toBe("\x1b[8;24;80t");
    expect(w(80, 24, "\x1b[>q").reply).toBe("\x1bP>|AirCreach\x1b\\");
  });

  it("DECRQM：开 1、关 2、不认得 0", () => {
    expect(w(80, 24, "\x1b[?25$p\x1b[?1$p\x1b[?9999$p").reply).toBe("\x1b[?25;1$y\x1b[?1;2$y\x1b[?9999;0$y");
    expect(w(80, 24, "\x1b[?2004h\x1b[?2004$p\x1b[4$p").reply).toBe("\x1b[?2004;1$y\x1b[4;2$y");
  });

  it("回答只含这一次写入产生的；半截的查询等收全了才回答一次", () => {
    let s = writeScreen(createScreen(80, 24), "\x1b[5");
    expect(s.reply).toBe("");
    s = writeScreen(s, "n");
    expect(s.reply).toBe("\x1b[0n");
    expect(writeScreen(s, "x").reply).toBe("");
  });
});

describe("OSC、DCS 与垃圾输入", () => {
  it("OSC 0 / 2 设标题（BEL 或 ST 结尾），OSC 1 与其余读完即丢", () => {
    expect(w(10, 1, "\x1b]0;hello\x07ab").title).toBe("hello");
    expect(w(10, 1, "\x1b]2;vim — x\x1b\\ab").title).toBe("vim — x");
    const s = w(10, 1, "\x1b]1;icon\x07\x1b]52;c;AAAA\x07\x1b]8;;http://x\x1b\\ab");
    expect([s.title, screenText(s)]).toEqual(["", ["ab"]]);
  });

  it("DCS、APC、PM、SOS 到 ST 为止整段丢掉", () => {
    expect(screenText(w(10, 1, "\x1bP1$r0m\x1b\\a\x1b_app\x1b\\b\x1b^pm\x1b\\c\x1bXsos\x1b\\d"))).toEqual(["abcd"]);
  });

  it("认不得的 CSI、ESC、字符集、控制字符不影响后面；CAN 取消序列；ESC 打断半截序列", () => {
    expect(screenText(w(20, 1, "a\x1b[?9999z\x1b[>5;6fb\x1b%G\x1b*0\x07\x00c"))).toEqual(["abc"]);
    expect(screenText(w(20, 1, "a\x1b[12\x18b"))).toEqual(["ab"]);
    expect(screenText(w(20, 1, "a\x1b[12\x1b[1mb"))).toEqual(["ab"]);
    expect(w(20, 1, "\x1b[?9999z").pending).toBe("");
  });

  it("没结束的超长序列被丢弃，不会越攒越大", () => {
    const s = writeScreen(createScreen(10, 1), "\x1b]0;" + "x".repeat(20000));
    expect(s.pending).toBe("");
  });
});
