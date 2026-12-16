/**
 * 终端屏幕模型（xterm 的常用部分，纯数据、无 DOM）：行缓冲 + 光标 + 当前样式 + 模式，写入逻辑在 write.ts。
 * 屏幕是不可变的：writeScreen / resizeScreen 返回新对象，没动过的行原样共享，界面按行引用判断要不要重画。
 * 有主屏（带回滚区）和备用屏（vim、less、top、htop 这类全屏程序用，大小正好是屏幕、没有回滚）。
 */

/** 颜色：调色板序号（0–255）或 #rrggbb；null 是终端默认色 */
export type TermColor = number | string | null;

export interface TermStyle {
  fg: TermColor;
  bg: TermColor;
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
  inverse: boolean;
  strike: boolean;
  hidden: boolean;
}

/** 一格：宽字符（中日韩、表情）占两格，第一格有 wide，第二格的 ch 是空串 */
export interface TermCell {
  ch: string;
  style: TermStyle;
  wide?: true;
}

export type TermLine = readonly TermCell[];

/** 光标：row 相对屏幕顶行，col 从 0 起；wrap 是“刚写满一行，下一个字符要先换行”（光标仍停在最后一列） */
export interface TermCursor {
  row: number;
  col: number;
  wrap: boolean;
}

export type Charset = "ascii" | "graphics";

/** 光标存档（ESC 7 / CSI s）：位置、样式、字符集和原点模式 */
export interface SavedCursor {
  cursor: TermCursor;
  style: TermStyle;
  origin: boolean;
  g: readonly [Charset, Charset];
  gl: 0 | 1;
}

export interface TermBuffer {
  lines: readonly TermLine[];
  cursor: TermCursor;
  saved: SavedCursor | null;
}

/** 程序用转义序列打开的模式；键盘和鼠标的编码要看它们 */
export interface TermModes {
  /** 应用光标键（DECCKM）：方向键、Home、End 发 ESC O x */
  appCursor: boolean;
  appKeypad: boolean;
  /** 括号粘贴（2004）：粘贴的内容前后加 ESC [200~ 与 ESC [201~ */
  bracketedPaste: boolean;
  cursorVisible: boolean;
  autowrap: boolean;
  /** 原点模式（DECOM）：光标定位相对滚动区域 */
  origin: boolean;
  /** 插入模式（IRM） */
  insert: boolean;
  /** 换行模式（LNM）：LF 同时回车 */
  newline: boolean;
  /** 焦点事件（1004） */
  focusReporting: boolean;
  /** 鼠标上报：0 关；1000 按下与松开；1002 加按住拖动；1003 加所有移动 */
  mouse: 0 | 1000 | 1002 | 1003;
  /** 鼠标用 SGR 编码（1006）；没开这个我们不上报（旧编码装不下大坐标，也装不下 UTF-8） */
  mouseSgr: boolean;
}

export type CursorShape = "block" | "underline" | "bar";

export interface TermScreen {
  readonly cols: number;
  readonly rows: number;
  /** 当前缓冲：主屏是 回滚区 + 屏幕（最后 rows 行是屏幕），备用屏恰好 rows 行 */
  readonly lines: readonly TermLine[];
  readonly cursor: TermCursor;
  readonly saved: SavedCursor | null;
  /** 另一个缓冲（主屏与备用屏互换） */
  readonly other: TermBuffer;
  /** 现在是不是备用屏 */
  readonly alt: boolean;
  readonly style: TermStyle;
  /** 滚动区域（DECSTBM）的上下行，含，从 0 起 */
  readonly top: number;
  readonly bottom: number;
  readonly tabs: readonly boolean[];
  readonly charset: { readonly g: readonly [Charset, Charset]; readonly gl: 0 | 1 };
  readonly modes: TermModes;
  readonly cursorShape: CursorShape;
  /** 程序用 OSC 0 / 2 设的窗口标题 */
  readonly title: string;
  /** 这一次写入产生的回答（设备属性、光标位置报告……），要原样发回给程序；每次写入重新算 */
  readonly reply: string;
  /** 最后写入的可打印字符（CSI b 重复它） */
  readonly lastChar: string;
  /** 还没收完的转义序列 */
  readonly pending: string;
  readonly scrollback: number;
}

export const DEFAULT_STYLE: TermStyle = { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false, inverse: false, strike: false, hidden: false };

export const DEFAULT_MODES: TermModes = {
  appCursor: false,
  appKeypad: false,
  bracketedPaste: false,
  cursorVisible: true,
  autowrap: true,
  origin: false,
  insert: false,
  newline: false,
  focusReporting: false,
  mouse: 0,
  mouseSgr: false,
};

export const defaultTabs = (cols: number): boolean[] => Array.from({ length: cols }, (_, i) => i > 0 && i % 8 === 0);

const emptyLines = (rows: number): TermLine[] => Array.from({ length: rows }, () => []);

export function createScreen(cols: number, rows: number, scrollback = 1000): TermScreen {
  return {
    cols,
    rows,
    lines: emptyLines(rows),
    cursor: { row: 0, col: 0, wrap: false },
    saved: null,
    other: { lines: emptyLines(rows), cursor: { row: 0, col: 0, wrap: false }, saved: null },
    alt: false,
    style: DEFAULT_STYLE,
    top: 0,
    bottom: rows - 1,
    tabs: defaultTabs(cols),
    charset: { g: ["ascii", "ascii"], gl: 0 },
    modes: DEFAULT_MODES,
    cursorShape: "block",
    title: "",
    reply: "",
    lastChar: "",
    pending: "",
    scrollback,
  };
}

function resizeBuffer(b: TermBuffer, alt: boolean, from: { cols: number; rows: number }, cols: number, rows: number): TermBuffer {
  let lines = b.lines.map((l) => (l.length > cols ? l.slice(0, cols) : l));
  let row: number;
  if (alt) {
    // 备用屏：上面对齐，多的截掉、少的补空行（程序收到窗口变化后会自己重画）
    lines = lines.slice(0, rows);
    while (lines.length < rows) lines.push([]);
    row = Math.min(b.cursor.row, rows - 1);
  } else {
    // 主屏：内容保留（行变少时上面的行进回滚区，变多时先从回滚区拿回来），光标停在原来那一行
    const abs = lines.length - from.rows + b.cursor.row;
    while (lines.length < rows) lines.push([]);
    // 光标下面多出来的空行先去掉，让光标那一行尽量留在屏幕里
    while (lines.length > rows && lines.length - 1 > abs && (lines[lines.length - 1]?.length ?? 0) === 0) lines.pop();
    while (lines.length < rows) lines.push([]);
    row = Math.min(rows - 1, Math.max(0, abs - (lines.length - rows)));
  }
  const clamp = (c: TermCursor): TermCursor => ({ row: Math.min(rows - 1, c.row), col: Math.min(cols - 1, c.col), wrap: false });
  return { lines, cursor: { row, col: Math.min(cols - 1, b.cursor.col), wrap: false }, saved: b.saved ? { ...b.saved, cursor: clamp(b.saved.cursor) } : null };
}

/** 改屏幕的列数与行数；滚动区域回到整屏，制表位重置 */
export function resizeScreen(screen: TermScreen, cols: number, rows: number): TermScreen {
  if (cols === screen.cols && rows === screen.rows) return screen;
  const from = { cols: screen.cols, rows: screen.rows };
  const active = resizeBuffer({ lines: screen.lines, cursor: screen.cursor, saved: screen.saved }, screen.alt, from, cols, rows);
  const other = resizeBuffer(screen.other, !screen.alt, from, cols, rows);
  return { ...screen, cols, rows, lines: active.lines, cursor: active.cursor, saved: active.saved, other, top: 0, bottom: rows - 1, tabs: defaultTabs(cols), pending: "", reply: "" };
}

/** 一行里样式相同的连续字符（画的时候一段一个元素）；宽字符单独成段，画时固定占两格宽 */
export interface TermSpan {
  text: string;
  style: TermStyle;
  wide?: true;
}

export const sameStyle = (a: TermStyle, b: TermStyle) =>
  a === b || (a.fg === b.fg && a.bg === b.bg && a.bold === b.bold && a.dim === b.dim && a.italic === b.italic && a.underline === b.underline && a.inverse === b.inverse && a.strike === b.strike && a.hidden === b.hidden);

export function spansOf(line: TermLine): TermSpan[] {
  const out: TermSpan[] = [];
  for (const c of line) {
    if (c.ch === "") continue;
    const last = out[out.length - 1];
    if (c.wide) out.push({ text: c.ch, style: c.style, wide: true });
    else if (last && !last.wide && sameStyle(last.style, c.style)) last.text += c.ch;
    else out.push({ text: c.ch, style: c.style });
  }
  return out;
}

