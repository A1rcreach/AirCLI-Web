import { charWidth } from "./width";
import {
  DEFAULT_MODES,
  DEFAULT_STYLE,
  defaultTabs,
  sameStyle,
  type Charset,
  type CursorShape,
  type SavedCursor,
  type TermBuffer,
  type TermCell,
  type TermColor,
  type TermModes,
  type TermScreen,
  type TermStyle,
} from "./screen";

/**
 * 写入一段程序输出，返回新的屏幕（原屏幕不变，没动过的行原样共享）。
 * 认得：
 * - 控制字符：BS、HT、LF / VT / FF、CR、SO / SI；
 * - ESC：保存 / 恢复光标（7 8）、IND NEL RI、HTS、RIS、DECALN、字符集指定（( ) 里的 0 与 B，0 是画线字符）、应用键盘（= >）；
 * - CSI：光标移动（A B C D E F G H f ` a d e）、制表（I Z g）、擦除（J K X，带当前背景色）、插入与删除（@ P L M）、滚动（S T）、
 *   滚动区域（r）、重复（b）、SGR（粗、暗、斜、下划线、反显、隐藏、删除线；16 / 256 色与真彩色，分号与冒号两种写法）、
 *   模式（h l：插入 4、换行 20、应用光标键 1、原点 6、自动换行 7、光标可见 25、备用屏 47 1047 1048 1049、鼠标 1000 1002 1003 1006、
 *   焦点事件 1004、括号粘贴 2004）、光标形状（SP q）、软复位（! p）；
 * - 查询并回答：设备属性（c、> c）、状态与光标位置（n）、窗口大小（18 t）、模式状态（$ p）、版本（> q）；
 * - OSC：0 与 2 设窗口标题，其余读完即丢；DCS、APC、PM、SOS 读到 ST 即丢。
 * 半截的转义序列存在 pending 里，下次接着解析。回答放在返回屏幕的 reply 里（只含这一次写入产生的）。
 */
export function writeScreen(screen: TermScreen, data: string): TermScreen {
  const m = new Machine(screen);
  m.run(screen.pending + data);
  return m.result();
}

/** 超过这个长度还没结束的转义序列当作垃圾丢掉 */
const MAX_PENDING = 16384;

const BLANK: TermCell = { ch: " ", style: DEFAULT_STYLE };

/** DEC 画线字符集（ESC ( 0）：0x60–0x7e 的映射 */
const GRAPHICS: Record<string, string> = {
  "`": "◆", a: "▒", f: "°", g: "±", h: "␤", i: "␋", j: "┘", k: "┐", l: "┌", m: "└", n: "┼", o: "⎺", p: "⎻", q: "─", r: "⎼", s: "⎽",
  t: "├", u: "┤", v: "┴", w: "┬", x: "│", y: "≤", z: "≥", "{": "π", "|": "≠", "}": "£", "~": "·",
};

const SHAPES: Record<number, CursorShape> = { 0: "block", 1: "block", 2: "block", 3: "underline", 4: "underline", 5: "bar", 6: "bar" };

class Machine {
  private readonly cols: number;
  private readonly rows: number;
  private readonly scrollback: number;
  private lines: TermCell[][];
  /** 这一次写入里新建或复制过的行：可以原地改 */
  private readonly owned = new Set<TermCell[]>();
  private row: number;
  private col: number;
  private wrap: boolean;
  private saved: SavedCursor | null;
  private other: TermBuffer;
  private alt: boolean;
  private style: TermStyle;
  private top: number;
  private bottom: number;
  private tabs: boolean[];
  private g: [Charset, Charset];
  private gl: 0 | 1;
  private modes: TermModes;
  private cursorShape: CursorShape;
  private title: string;
  private reply = "";
  private lastChar: string;
  private pending = "";

  constructor(s: TermScreen) {
    this.cols = s.cols;
    this.rows = s.rows;
    this.scrollback = s.scrollback;
    this.lines = s.lines.slice() as TermCell[][];
    this.row = s.cursor.row;
    this.col = s.cursor.col;
    this.wrap = s.cursor.wrap;
    this.saved = s.saved;
    this.other = s.other;
    this.alt = s.alt;
    this.style = s.style;
    this.top = s.top;
    this.bottom = s.bottom;
    this.tabs = s.tabs.slice();
    this.g = [s.charset.g[0], s.charset.g[1]];
    this.gl = s.charset.gl;
    this.modes = s.modes;
    this.cursorShape = s.cursorShape;
    this.title = s.title;
    this.lastChar = s.lastChar;
  }

  result(): TermScreen {
    return {
      cols: this.cols,
      rows: this.rows,
      lines: this.lines,
      cursor: { row: this.row, col: this.col, wrap: this.wrap },
      saved: this.saved,
      other: this.other,
      alt: this.alt,
      style: this.style,
      top: this.top,
      bottom: this.bottom,
      tabs: this.tabs,
      charset: { g: this.g, gl: this.gl },
      modes: this.modes,
      cursorShape: this.cursorShape,
      title: this.title,
      reply: this.reply,
      lastChar: this.lastChar,
      pending: this.pending,
      scrollback: this.scrollback,
    };
  }

  // ---- 行与单元格 ----

  private base = () => this.lines.length - this.rows;

  /** 屏幕第 r 行，可原地改 */
  private line(r: number): TermCell[] {
    const abs = this.base() + r;
    const cur = this.lines[abs] as TermCell[];
    if (this.owned.has(cur)) return cur;
    const copy = cur.slice();
    this.owned.add(copy);
    this.lines[abs] = copy;
    return copy;
  }

  /** 擦除出来的格子带当前背景色（xterm 的 BCE），没有背景色就是默认空格 */
  private eraseCell(): TermCell {
    return this.style.bg === null ? BLANK : { ch: " ", style: { ...DEFAULT_STYLE, bg: this.style.bg } };
  }

  private blankRow(): TermCell[] {
    const row = this.style.bg === null ? [] : Array.from({ length: this.cols }, () => this.eraseCell());
    this.owned.add(row);
    return row;
  }

  private pad(row: TermCell[], to: number) {
    while (row.length < to) row.push(BLANK);
  }

  /** 擦掉第 r 行的 [from, to)（to 不含） */
  private erase(r: number, from: number, to: number) {
    const end = Math.min(to, this.cols);
    if (from >= end) return;
    const row = this.line(r);
    if (from > 0 && row[from]?.ch === "") row[from - 1] = BLANK;
    if (row[end]?.ch === "") row[end] = BLANK;
    if (this.style.bg === null) {
      if (end >= row.length) row.length = Math.min(row.length, from);
      else for (let k = from; k < end; k++) row[k] = BLANK;
      return;
    }
    this.pad(row, from);
    const cell = this.eraseCell();
    for (let k = from; k < end; k++) row[k] = cell;
  }

  // ---- 滚动 ----

  private scrollUp(n: number) {
    const count = Math.min(n, this.bottom - this.top + 1);
    if (!this.alt && this.top === 0 && this.bottom === this.rows - 1) {
      for (let k = 0; k < count; k++) this.lines.push(this.blankRow());
      const extra = this.lines.length - this.rows - this.scrollback;
      if (extra > 0) this.lines.splice(0, extra);
      return;
    }
    for (let k = 0; k < count; k++) {
      const b = this.base();
      this.lines.splice(b + this.top, 1);
      this.lines.splice(b + this.bottom, 0, this.blankRow());
    }
  }

  private scrollDown(n: number) {
    const count = Math.min(n, this.bottom - this.top + 1);
    for (let k = 0; k < count; k++) {
      const b = this.base();
      this.lines.splice(b + this.bottom, 1);
      this.lines.splice(b + this.top, 0, this.blankRow());
    }
  }

  private index() {
    if (this.row === this.bottom) this.scrollUp(1);
    else if (this.row < this.rows - 1) this.row++;
    this.wrap = false;
  }

  private reverseIndex() {
    if (this.row === this.top) this.scrollDown(1);
    else if (this.row > 0) this.row--;
    this.wrap = false;
  }

  // ---- 光标 ----

  private moveTo(row: number, col: number) {
    const lo = this.modes.origin ? this.top : 0;
    const hi = this.modes.origin ? this.bottom : this.rows - 1;
    this.row = Math.min(hi, Math.max(lo, row + lo));
    this.col = Math.min(this.cols - 1, Math.max(0, col));
    this.wrap = false;
  }

  private save() {
    this.saved = { cursor: { row: this.row, col: this.col, wrap: this.wrap }, style: this.style, origin: this.modes.origin, g: [this.g[0], this.g[1]], gl: this.gl };
  }

  private restore() {
    const s = this.saved;
    if (!s) {
      this.row = 0;
      this.col = 0;
      this.wrap = false;
      return;
    }
    this.row = Math.min(this.rows - 1, s.cursor.row);
    this.col = Math.min(this.cols - 1, s.cursor.col);
    this.wrap = s.cursor.wrap;
    this.style = s.style;
    this.modes = { ...this.modes, origin: s.origin };
    this.g = [s.g[0], s.g[1]];
    this.gl = s.gl;
  }

  private nextTab(col: number, n: number): number {
    let c = col;
    for (let k = 0; k < n; k++) {
      c++;
      while (c < this.cols - 1 && !this.tabs[c]) c++;
      if (c >= this.cols - 1) return this.cols - 1;
    }
    return c;
  }

  private prevTab(col: number, n: number): number {
    let c = col;
    for (let k = 0; k < n; k++) {
      c--;
      while (c > 0 && !this.tabs[c]) c--;
      if (c <= 0) return 0;
    }
    return c;
  }

  // ---- 备用屏 ----

  private swapBuffers() {
    const active: TermBuffer = { lines: this.lines, cursor: { row: this.row, col: this.col, wrap: this.wrap }, saved: this.saved };
    this.lines = this.other.lines.slice() as TermCell[][];
    this.row = this.other.cursor.row;
    this.col = this.other.cursor.col;
    this.wrap = false;
    this.saved = this.other.saved;
    this.other = active;
    this.alt = !this.alt;
    this.top = 0;
    this.bottom = this.rows - 1;
  }

  private enterAlt() {
    if (!this.alt) this.swapBuffers();
  }

  private leaveAlt() {
    if (this.alt) this.swapBuffers();
  }

  private clearAll() {
    for (let r = 0; r < this.rows; r++) this.erase(r, 0, this.cols);
  }

  // ---- 写字符 ----

  private put(ch: string, cp: number) {
    const w = charWidth(cp);
    if (w === 0) {
      // 组合字符并到前一格
      const r = this.line(this.row);
      let c = this.wrap ? this.col : this.col - 1;
      if (c >= 0 && r[c]?.ch === "") c--;
      const prev = c >= 0 ? r[c] : undefined;
      if (prev) r[c] = { ...prev, ch: prev.ch + ch };
      return;
    }
    if (this.wrap || (w === 2 && this.col === this.cols - 1)) {
      if (this.modes.autowrap) {
        this.col = 0;
        this.index();
      } else if (w === 2) return;
    }
    const row = this.line(this.row);
    this.pad(row, this.col);
    if (this.modes.insert) {
      row.splice(this.col, 0, ...Array.from({ length: w }, () => BLANK));
      if (row.length > this.cols) row.length = this.cols;
    }
    if (this.col > 0 && row[this.col]?.ch === "") row[this.col - 1] = BLANK;
    if (row[this.col + w]?.ch === "") row[this.col + w] = BLANK;
    row[this.col] = w === 2 ? { ch, style: this.style, wide: true } : { ch, style: this.style };
    if (w === 2) row[this.col + 1] = { ch: "", style: this.style };
    this.col += w;
    if (this.col >= this.cols) {
      this.col = this.cols - 1;
      this.wrap = this.modes.autowrap;
    } else this.wrap = false;
    this.lastChar = ch;
  }

  private print(ch: string, cp: number) {
    const set = this.gl === 0 ? this.g[0] : this.g[1];
    if (set === "graphics" && ch in GRAPHICS) {
      const g = GRAPHICS[ch] as string;
      this.put(g, g.codePointAt(0) as number);
    } else this.put(ch, cp);
  }

  private control(c: number) {
    switch (c) {
      case 0x08:
        this.col = Math.max(0, this.col - 1);
        this.wrap = false;
        break;
      case 0x09:
        this.col = this.nextTab(this.col, 1);
        this.wrap = false;
        break;
      case 0x0a:
      case 0x0b:
      case 0x0c:
        this.index();
        if (this.modes.newline) this.col = 0;
        break;
      case 0x0d:
        this.col = 0;
        this.wrap = false;
        break;
      case 0x0e:
        this.gl = 1;
        break;
      case 0x0f:
        this.gl = 0;
        break;
    }
  }

  // ---- 解析 ----

  run(text: string) {
    let i = 0;
    const n = text.length;
    while (i < n) {
      const c = text.charCodeAt(i);
      if (c >= 0x20 && c !== 0x7f) {
        const cp = text.codePointAt(i) as number;
        const ch = String.fromCodePoint(cp);
        i += ch.length;
        this.print(ch, cp);
      } else if (c === 0x1b) {
        const j = this.escape(text, i);
        if (j < 0) {
          const rest = text.slice(i);
          this.pending = rest.length > MAX_PENDING ? "" : rest;
          return;
        }
        i = j;
      } else {
        this.control(c);
        i++;
      }
    }
  }

  /** 解析 i 处的 ESC 序列，返回下一个位置；序列没收完返回 -1 */
  private escape(text: string, i: number): number {
    const next = text[i + 1];
    if (next === undefined) return -1;
    if (next === "[") return this.csi(text, i + 2);
    if (next === "]") {
      const bel = text.indexOf("\x07", i + 2);
      const st = text.indexOf("\x1b\\", i + 2);
      const end = bel < 0 ? st : st < 0 ? bel : Math.min(bel, st);
      if (end < 0) return -1;
      this.osc(text.slice(i + 2, end));
      return end + (end === st ? 2 : 1);
    }
    if (next === "P" || next === "_" || next === "^" || next === "X") {
      const st = text.indexOf("\x1b\\", i + 2);
      return st < 0 ? -1 : st + 2;
    }
    let j = i + 1;
    while (j < text.length && text.charCodeAt(j) >= 0x20 && text.charCodeAt(j) <= 0x2f) j++;
    if (j >= text.length) return -1;
    const inter = text.slice(i + 1, j);
    const final = text[j] as string;
    if (inter === "") this.escFinal(final);
    else if (inter === "(") this.g[0] = final === "0" ? "graphics" : "ascii";
    else if (inter === ")") this.g[1] = final === "0" ? "graphics" : "ascii";
    else if (inter === "#" && final === "8") {
      const e: TermCell = { ch: "E", style: DEFAULT_STYLE };
      for (let r = 0; r < this.rows; r++) {
        const row = this.line(r);
        row.length = 0;
        for (let c = 0; c < this.cols; c++) row.push(e);
      }
    }
    return j + 1;
  }

  private osc(body: string) {
    const semi = body.indexOf(";");
    const code = semi < 0 ? body : body.slice(0, semi);
    if (code === "0" || code === "2") this.title = semi < 0 ? "" : body.slice(semi + 1, semi + 201);
  }

  private escFinal(f: string) {
    switch (f) {
      case "7":
        this.save();
        break;
      case "8":
        this.restore();
        break;
      case "D":
        this.index();
        break;
      case "E":
        this.col = 0;
        this.index();
        break;
      case "M":
        this.reverseIndex();
        break;
      case "H":
        this.tabs[this.col] = true;
        break;
      case "=":
        this.modes = { ...this.modes, appKeypad: true };
        break;
      case ">":
        this.modes = { ...this.modes, appKeypad: false };
        break;
      case "c":
        this.fullReset();
        break;
    }
  }

  private fullReset() {
    this.leaveAlt();
    this.lines = Array.from({ length: this.rows }, () => []);
    this.other = { lines: Array.from({ length: this.rows }, () => []), cursor: { row: 0, col: 0, wrap: false }, saved: null };
    this.row = 0;
    this.col = 0;
    this.wrap = false;
    this.saved = null;
    this.style = DEFAULT_STYLE;
    this.top = 0;
    this.bottom = this.rows - 1;
    this.tabs = defaultTabs(this.cols);
    this.g = ["ascii", "ascii"];
    this.gl = 0;
    this.modes = DEFAULT_MODES;
    this.cursorShape = "block";
    this.lastChar = "";
  }

  private softReset() {
    this.style = DEFAULT_STYLE;
    this.top = 0;
    this.bottom = this.rows - 1;
    this.saved = null;
    this.g = ["ascii", "ascii"];
    this.gl = 0;
    this.modes = { ...this.modes, appCursor: false, appKeypad: false, cursorVisible: true, autowrap: true, origin: false, insert: false, newline: false };
    this.cursorShape = "block";
  }

  private csi(text: string, start: number): number {
    let params = "";
    let inter = "";
    for (let j = start; j < text.length; j++) {
      const c = text.charCodeAt(j);
      if (c >= 0x40 && c <= 0x7e) {
        this.dispatch(params, inter, text[j] as string);
        return j + 1;
      }
      if (c >= 0x30 && c <= 0x3f) params += text[j];
      else if (c >= 0x20 && c <= 0x2f) inter += text[j];
      else if (c === 0x1b) return j;
      else if (c === 0x18 || c === 0x1a) return j + 1;
    }
    return -1;
  }

  private dispatch(raw: string, inter: string, final: string) {
    const prefix = raw !== "" && "?<=>".includes(raw[0] as string) ? (raw[0] as string) : "";
    const body = raw.slice(prefix.length);
    const groups = body === "" ? [] : body.split(";").map((g) => g.split(":").map((x) => (x === "" ? NaN : Number(x))));
    const p = groups.map((g) => g[0] as number);
    /** 第 i 个参数；没写或写 0 取默认值 d */
    const num = (i: number, d: number) => {
      const v = p[i];
      return v !== undefined && Number.isFinite(v) && v > 0 ? v : d;
    };
    if (inter === "") {
      if (prefix === "") this.standard(final, p, num, groups);
      else if (prefix === "?") this.privateCsi(final, p);
      else if (prefix === ">") this.secondary(final, p);
      return;
    }
    if (inter === " " && final === "q" && prefix === "") {
      this.cursorShape = SHAPES[Number.isFinite(p[0]) ? (p[0] as number) : 0] ?? "block";
    } else if (inter === "!" && final === "p" && prefix === "") this.softReset();
    else if (inter === "$" && final === "p" && (prefix === "" || prefix === "?")) {
      const code = p[0] as number;
      this.reply += "\x1b[" + (prefix === "?" ? "?" : "") + code + ";" + this.modeState(code, prefix === "?") + "$y";
    }
  }

  private standard(final: string, p: number[], num: (i: number, d: number) => number, groups: number[][]) {
    const { rows, cols } = this;
    switch (final) {
      case "@": {
        const row = this.line(this.row);
        const n = Math.min(num(0, 1), cols - this.col);
        this.pad(row, this.col);
        const cell = this.eraseCell();
        row.splice(this.col, 0, ...Array.from({ length: n }, () => cell));
        if (row.length > cols) row.length = cols;
        this.wrap = false;
        break;
      }
      case "A":
        this.row = Math.max(this.row >= this.top ? this.top : 0, this.row - num(0, 1));
        this.wrap = false;
        break;
      case "B":
      case "e":
        this.row = Math.min(this.row <= this.bottom ? this.bottom : rows - 1, this.row + num(0, 1));
        this.wrap = false;
        break;
      case "C":
      case "a":
        this.col = Math.min(cols - 1, this.col + num(0, 1));
        this.wrap = false;
        break;
      case "D":
        this.col = Math.max(0, this.col - num(0, 1));
        this.wrap = false;
        break;
      case "E":
        this.row = Math.min(this.row <= this.bottom ? this.bottom : rows - 1, this.row + num(0, 1));
        this.col = 0;
        this.wrap = false;
        break;
      case "F":
        this.row = Math.max(this.row >= this.top ? this.top : 0, this.row - num(0, 1));
        this.col = 0;
        this.wrap = false;
        break;
      case "G":
      case "`":
        this.col = Math.min(cols - 1, num(0, 1) - 1);
        this.wrap = false;
        break;
      case "H":
      case "f":
        this.moveTo(num(0, 1) - 1, num(1, 1) - 1);
        break;
      case "I":
        this.col = this.nextTab(this.col, num(0, 1));
        this.wrap = false;
        break;
      case "Z":
        this.col = this.prevTab(this.col, num(0, 1));
        this.wrap = false;
        break;
      case "J": {
        const mode = p[0] === undefined || Number.isNaN(p[0]) ? 0 : p[0];
        if (mode === 0) {
          this.erase(this.row, this.col, cols);
          for (let r = this.row + 1; r < rows; r++) this.erase(r, 0, cols);
        } else if (mode === 1) {
          for (let r = 0; r < this.row; r++) this.erase(r, 0, cols);
          this.erase(this.row, 0, this.col + 1);
        } else if (mode === 2 || mode === 3) {
          this.clearAll();
          if (mode === 3 && !this.alt) this.lines.splice(0, this.base());
        }
        break;
      }
      case "K": {
        const mode = p[0] === undefined || Number.isNaN(p[0]) ? 0 : p[0];
        if (mode === 0) this.erase(this.row, this.col, cols);
        else if (mode === 1) this.erase(this.row, 0, this.col + 1);
        else if (mode === 2) this.erase(this.row, 0, cols);
        break;
      }
      case "L":
      case "M": {
        if (this.row < this.top || this.row > this.bottom) break;
        const n = Math.min(num(0, 1), this.bottom - this.row + 1);
        const b = this.base();
        for (let k = 0; k < n; k++) {
          if (final === "L") {
            this.lines.splice(b + this.bottom, 1);
            this.lines.splice(b + this.row, 0, this.blankRow());
          } else {
            this.lines.splice(b + this.row, 1);
            this.lines.splice(b + this.bottom, 0, this.blankRow());
          }
        }
        this.col = 0;
        this.wrap = false;
        break;
      }
      case "P": {
        const row = this.line(this.row);
        const n = Math.min(num(0, 1), cols - this.col);
        if (this.col < row.length) row.splice(this.col, n);
        if (this.style.bg !== null) {
          const cell = this.eraseCell();
          this.pad(row, this.col);
          while (row.length < cols) row.push(cell);
        }
        this.wrap = false;
        break;
      }
      case "S":
        this.scrollUp(num(0, 1));
        break;
      case "T":
        if (groups.length <= 1) this.scrollDown(num(0, 1));
        break;
      case "X":
        this.erase(this.row, this.col, this.col + num(0, 1));
        break;
      case "b": {
        const ch = this.lastChar;
        if (!ch) break;
        const cp = ch.codePointAt(0) as number;
        for (let k = Math.min(num(0, 1), cols * rows); k > 0; k--) this.put(ch, cp);
        break;
      }
      case "c":
        if (!p[0]) this.reply += "\x1b[?62;22c";
        break;
      case "d":
        this.moveTo(num(0, 1) - 1, this.col);
        break;
      case "g":
        if (p[0] === 3) this.tabs.fill(false);
        else if (!p[0]) this.tabs[this.col] = false;
        break;
      case "h":
      case "l":
        for (const code of p) {
          if (code === 4) this.modes = { ...this.modes, insert: final === "h" };
          else if (code === 20) this.modes = { ...this.modes, newline: final === "h" };
        }
        break;
      case "m":
        this.style = sgr(this.style, groups);
        break;
      case "n":
        if (p[0] === 5) this.reply += "\x1b[0n";
        else if (p[0] === 6) this.reply += "\x1b[" + (this.row - (this.modes.origin ? this.top : 0) + 1) + ";" + (this.col + 1) + "R";
        break;
      case "r": {
        const t = num(0, 1) - 1;
        const b = num(1, rows) - 1;
        if (t < b && b < rows) {
          this.top = t;
          this.bottom = b;
          this.moveTo(0, 0);
        }
        break;
      }
      case "s":
        if (groups.length === 0) this.save();
        break;
      case "t":
        if (p[0] === 18) this.reply += "\x1b[8;" + rows + ";" + cols + "t";
        break;
      case "u":
        this.restore();
        break;
    }
  }

  private privateCsi(final: string, p: number[]) {
    if (final === "h" || final === "l") {
      for (const code of p) this.setMode(code, final === "h");
    } else if (final === "n" && p[0] === 6) this.reply += "\x1b[?" + (this.row - (this.modes.origin ? this.top : 0) + 1) + ";" + (this.col + 1) + "R";
  }

  private secondary(final: string, p: number[]) {
    if (final === "c" && !p[0]) this.reply += "\x1b[>0;276;0c";
    else if (final === "q" && !p[0]) this.reply += "\x1bP>|AirCreach\x1b\\";
  }

  private setMode(code: number, on: boolean) {
    const set = (patch: Partial<TermModes>) => {
      this.modes = { ...this.modes, ...patch };
    };
    switch (code) {
      case 1:
        set({ appCursor: on });
        break;
      case 6:
        set({ origin: on });
        this.moveTo(0, 0);
        break;
      case 7:
        set({ autowrap: on });
        break;
      case 25:
        set({ cursorVisible: on });
        break;
      case 66:
        set({ appKeypad: on });
        break;
      case 47:
        if (on) this.enterAlt();
        else this.leaveAlt();
        break;
      case 1047:
        if (on) this.enterAlt();
        else {
          if (this.alt) this.clearAll();
          this.leaveAlt();
        }
        break;
      case 1048:
        if (on) this.save();
        else this.restore();
        break;
      case 1049:
        if (on) {
          if (!this.alt) {
            this.save();
            this.enterAlt();
            this.clearAll();
          }
        } else if (this.alt) {
          this.leaveAlt();
          this.restore();
        }
        break;
      case 1000:
      case 1002:
      case 1003:
        if (on) set({ mouse: code });
        else if (this.modes.mouse === code) set({ mouse: 0 });
        break;
      case 1004:
        set({ focusReporting: on });
        break;
      case 1006:
        set({ mouseSgr: on });
        break;
      case 2004:
        set({ bracketedPaste: on });
        break;
    }
  }

  /** DECRQM 的回答：1 开、2 关、0 不认得 */
  private modeState(code: number, dec: boolean): 0 | 1 | 2 {
    const flag = (v: boolean): 1 | 2 => (v ? 1 : 2);
    const m = this.modes;
    if (!dec) return code === 4 ? flag(m.insert) : code === 20 ? flag(m.newline) : 0;
    switch (code) {
      case 1:
        return flag(m.appCursor);
      case 6:
        return flag(m.origin);
      case 7:
        return flag(m.autowrap);
      case 25:
        return flag(m.cursorVisible);
      case 66:
        return flag(m.appKeypad);
      case 47:
      case 1047:
      case 1049:
        return flag(this.alt);
      case 1000:
      case 1002:
      case 1003:
        return flag(m.mouse === code);
      case 1004:
        return flag(m.focusReporting);
      case 1006:
        return flag(m.mouseSgr);
      case 2004:
        return flag(m.bracketedPaste);
      case 2026:
        return 2;
      default:
        return 0;
    }
  }
}

/** SGR 参数改样式；没变就返回原对象 */
function sgr(base: TermStyle, groups: readonly number[][]): TermStyle {
  const s: TermStyle = { ...base };
  const list = groups.length ? groups : [[0]];
  for (let i = 0; i < list.length; i++) {
    const g = list[i] as number[];
    const raw = g[0] as number;
    const p = Number.isFinite(raw) ? raw : 0;
    if (p === 0) Object.assign(s, DEFAULT_STYLE);
    else if (p === 1) s.bold = true;
    else if (p === 2) s.dim = true;
    else if (p === 3) s.italic = true;
    else if (p === 4) s.underline = g.length > 1 ? g[1] !== 0 : true;
    else if (p === 7) s.inverse = true;
    else if (p === 8) s.hidden = true;
    else if (p === 9) s.strike = true;
    else if (p === 21) s.underline = true;
    else if (p === 22) s.bold = s.dim = false;
    else if (p === 23) s.italic = false;
    else if (p === 24) s.underline = false;
    else if (p === 27) s.inverse = false;
    else if (p === 28) s.hidden = false;
    else if (p === 29) s.strike = false;
    else if (p >= 30 && p <= 37) s.fg = p - 30;
    else if (p >= 90 && p <= 97) s.fg = p - 90 + 8;
    else if (p >= 40 && p <= 47) s.bg = p - 40;
    else if (p >= 100 && p <= 107) s.bg = p - 100 + 8;
    else if (p === 39) s.fg = null;
    else if (p === 49) s.bg = null;
    else if (p === 38 || p === 48 || p === 58) {
      let color: TermColor = null;
      if (g.length > 1) {
        // 冒号写法：38:5:n 或 38:2:[色彩空间]:r:g:b
        const mode = g[1];
        if (mode === 5) color = clampIndex(g[2]);
        else if (mode === 2 && g.length >= 5) color = rgb(g[g.length - 3], g[g.length - 2], g[g.length - 1]);
      } else {
        // 分号写法：38;5;n 或 38;2;r;g;b
        const mode = list[i + 1]?.[0];
        if (mode === 5) {
          color = clampIndex(list[i + 2]?.[0]);
          i += 2;
        } else if (mode === 2) {
          color = rgb(list[i + 2]?.[0], list[i + 3]?.[0], list[i + 4]?.[0]);
          i += 4;
        }
      }
      if (p === 38) s.fg = color;
      else if (p === 48) s.bg = color;
    }
  }
  return sameStyle(s, base) ? base : s;
}

const clampIndex = (v: number | undefined): number => Math.max(0, Math.min(255, Number.isFinite(v) ? (v as number) : 0));

function rgb(r: number | undefined, g: number | undefined, b: number | undefined): string {
  const hex = (v: number | undefined) => clampIndex(v).toString(16).padStart(2, "0");
  return "#" + hex(r) + hex(g) + hex(b);
}
