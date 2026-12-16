/**
 * 终端屏幕模型（xterm 风格的一个子集，纯数据、无 DOM）：行缓冲 + 光标 + 当前样式，按收到的文本逐字更新。
 * 认得：可打印字符（满行自动换行）、CR、LF、BS、TAB；CSI 的 SGR（粗、暗、斜、下划线、反显、16 / 256 / 真彩色前景与背景）、
 * 光标移动（A B C D G H f）、擦除（J K）；OSC（窗口标题等）读完即丢；其余转义序列忽略。
 * 跨两次 write 的半截转义序列先存着，下次接着解析。滚出屏幕的行进回滚区，回滚区有上限。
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
}

export interface TermCell {
  ch: string;
  style: TermStyle;
}

export interface TermScreen {
  readonly cols: number;
  readonly rows: number;
  /** 回滚区 + 屏幕：最后 rows 行是屏幕 */
  readonly lines: readonly (readonly TermCell[])[];
  /** 光标：row 相对屏幕顶行，col 从 0 起 */
  readonly cursor: { row: number; col: number };
  readonly style: TermStyle;
  /** 还没收完的转义序列 */
  readonly pending: string;
  readonly scrollback: number;
}

export const DEFAULT_STYLE: TermStyle = { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false, inverse: false };

export function createScreen(cols: number, rows: number, scrollback = 1000): TermScreen {
  return { cols, rows, lines: Array.from({ length: rows }, () => []), cursor: { row: 0, col: 0 }, style: DEFAULT_STYLE, pending: "", scrollback };
}

/** 改屏幕的列数与行数：内容保留（行变少时上面的行进回滚区，变多时先从回滚区拿回来），光标停在原来那一行 */
export function resizeScreen(screen: TermScreen, cols: number, rows: number): TermScreen {
  if (cols === screen.cols && rows === screen.rows) return screen;
  const lines = screen.lines.map((l) => [...l]);
  const abs = lines.length - screen.rows + screen.cursor.row;
  while (lines.length < rows) lines.push([]);
  // 光标下面多出来的空行先去掉，让光标那一行尽量留在屏幕里
  while (lines.length > rows && lines.length - 1 > abs && (lines[lines.length - 1]?.length ?? 0) === 0) lines.pop();
  while (lines.length < rows) lines.push([]);
  const top = lines.length - rows;
  return { ...screen, cols, rows, lines, cursor: { row: Math.min(rows - 1, Math.max(0, abs - top)), col: Math.min(cols - 1, screen.cursor.col) } };
}

/** 一行里样式相同的连续字符（画的时候一段一个元素） */
export interface TermSpan {
  text: string;
  style: TermStyle;
}

export function spansOf(line: readonly TermCell[]): TermSpan[] {
  const out: TermSpan[] = [];
  for (const c of line) {
    const last = out[out.length - 1];
    if (last && last.style === c.style) last.text += c.ch;
    else out.push({ text: c.ch, style: c.style });
  }
  return out;
}

/** 写入一段输出，返回新的屏幕（原屏幕不变） */
export function writeScreen(screen: TermScreen, data: string): TermScreen {
  const lines = screen.lines.map((l) => [...l]);
  let { row, col } = screen.cursor;
  let style = screen.style;
  const { cols, rows } = screen;
  const top = () => lines.length - rows;
  const lineAt = (r: number) => lines[top() + r] as TermCell[];
  const blank = (): TermCell => ({ ch: " ", style });
  const newline = () => {
    if (row < rows - 1) row++;
    else {
      lines.push([]);
      if (lines.length - rows > screen.scrollback) lines.splice(0, lines.length - rows - screen.scrollback);
    }
  };
  const put = (ch: string) => {
    if (col >= cols) {
      col = 0;
      newline();
    }
    const line = lineAt(row);
    while (line.length < col) line.push(blank());
    line[col] = { ch, style };
    col++;
  };
  const csi = (params: string, final: string) => {
    const nums = params.replace(/^\?/, "").split(";").map((p) => (p === "" ? NaN : Number(p)));
    const n = (i: number, d: number) => (Number.isFinite(nums[i]) ? (nums[i] as number) : d);
    switch (final) {
      case "m":
        style = sgr(style, nums);
        break;
      case "A":
        row = Math.max(0, row - n(0, 1));
        break;
      case "B":
        row = Math.min(rows - 1, row + n(0, 1));
        break;
      case "C":
        col = Math.min(cols - 1, col + n(0, 1));
        break;
      case "D":
        col = Math.max(0, col - n(0, 1));
        break;
      case "G":
        col = Math.min(cols - 1, Math.max(0, n(0, 1) - 1));
        break;
      case "H":
      case "f":
        row = Math.min(rows - 1, Math.max(0, n(0, 1) - 1));
        col = Math.min(cols - 1, Math.max(0, n(1, 1) - 1));
        break;
      case "K": {
        const line = lineAt(row);
        const mode = n(0, 0);
        if (mode === 0) line.length = Math.min(line.length, col);
        else if (mode === 1) for (let i = 0; i <= col && i < line.length; i++) line[i] = blank();
        else line.length = 0;
        break;
      }
      case "J": {
        const mode = n(0, 0);
        if (mode === 2 || mode === 3) for (let r = 0; r < rows; r++) lineAt(r).length = 0;
        else if (mode === 0) {
          lineAt(row).length = Math.min(lineAt(row).length, col);
          for (let r = row + 1; r < rows; r++) lineAt(r).length = 0;
        } else for (let r = 0; r < row; r++) lineAt(r).length = 0;
        if (mode === 3) lines.splice(0, top());
        break;
      }
    }
  };
  const text = screen.pending + data;
  let i = 0;
  let pending = "";
  while (i < text.length) {
    const ch = text[i] as string;
    if (ch === "\x1b") {
      const next = text[i + 1];
      if (next === undefined) {
        pending = text.slice(i);
        break;
      }
      if (next === "[") {
        let j = i + 2;
        while (j < text.length && !/[\x40-\x7e]/.test(text[j] as string)) j++;
        if (j >= text.length) {
          pending = text.slice(i);
          break;
        }
        csi(text.slice(i + 2, j), text[j] as string);
        i = j + 1;
        continue;
      }
      if (next === "]") {
        const bel = text.indexOf("\x07", i + 2);
        const st = text.indexOf("\x1b\\", i + 2);
        const end = bel < 0 ? st : st < 0 ? bel : Math.min(bel, st);
        if (end < 0) {
          pending = text.slice(i);
          break;
        }
        i = end + (end === st ? 2 : 1);
        continue;
      }
      i += 2;
      continue;
    }
    if (ch === "\r") col = 0;
    else if (ch === "\n") newline();
    else if (ch === "\b") col = Math.max(0, col - 1);
    else if (ch === "\t") col = Math.min(cols - 1, (Math.floor(col / 8) + 1) * 8);
    else if (ch >= " " && ch !== "\x7f") put(ch);
    i++;
  }
  return { ...screen, lines, cursor: { row, col }, style, pending };
}

/** SGR 参数改样式；同一组参数得到同一个样式对象，相邻的同样式字符才能合成一段 */
function sgr(base: TermStyle, nums: readonly number[]): TermStyle {
  let s: TermStyle = { ...base };
  const list = nums.length ? nums : [0];
  for (let i = 0; i < list.length; i++) {
    const p = Number.isFinite(list[i]) ? (list[i] as number) : 0;
    if (p === 0) s = { ...DEFAULT_STYLE };
    else if (p === 1) s.bold = true;
    else if (p === 2) s.dim = true;
    else if (p === 3) s.italic = true;
    else if (p === 4) s.underline = true;
    else if (p === 7) s.inverse = true;
    else if (p === 22) s.bold = s.dim = false;
    else if (p === 23) s.italic = false;
    else if (p === 24) s.underline = false;
    else if (p === 27) s.inverse = false;
    else if (p >= 30 && p <= 37) s.fg = p - 30;
    else if (p >= 90 && p <= 97) s.fg = p - 90 + 8;
    else if (p >= 40 && p <= 47) s.bg = p - 40;
    else if (p >= 100 && p <= 107) s.bg = p - 100 + 8;
    else if (p === 39) s.fg = null;
    else if (p === 49) s.bg = null;
    else if (p === 38 || p === 48) {
      const mode = list[i + 1];
      let color: TermColor = null;
      if (mode === 5) {
        color = Number(list[i + 2] ?? 0);
        i += 2;
      } else if (mode === 2) {
        const hex = (v: number | undefined) => Math.max(0, Math.min(255, Number(v ?? 0))).toString(16).padStart(2, "0");
        color = "#" + hex(list[i + 2]) + hex(list[i + 3]) + hex(list[i + 4]);
        i += 4;
      }
      if (p === 38) s.fg = color;
      else s.bg = color;
    }
  }
  return sameStyle(s, base) ? base : s;
}

const sameStyle = (a: TermStyle, b: TermStyle) => a.fg === b.fg && a.bg === b.bg && a.bold === b.bold && a.dim === b.dim && a.italic === b.italic && a.underline === b.underline && a.inverse === b.inverse;
