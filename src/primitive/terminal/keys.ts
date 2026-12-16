import type { TermModes } from "./screen";

/**
 * 按键 → 发给终端的字节（xterm 的常用序列）：可打印字符原样；回车 CR、退格 DEL、Tab、Esc；
 * 方向键、Home、End：平时 CSI x，应用光标键模式（DECCKM）下 SS3 x；
 * Insert / Delete / PageUp / PageDown、F1–F12；带 Shift / Alt / Ctrl 的功能键按 xterm 的修饰参数写（CSI 1;5 A 是 Ctrl+上）；
 * Ctrl+字母 是 0x01–0x1a（Ctrl+[ \ ] ^ _ 与空格照 ASCII）；Alt+字符 前面加 ESC。
 * 认不得的键返回 null（交给浏览器，例如 Ctrl+Shift+C 复制）。
 */
export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

const ESC = "\x1b";

/** 方向键与 Home / End：最后一个字符 */
const CURSOR_KEYS: Record<string, string> = { ArrowUp: "A", ArrowDown: "B", ArrowRight: "C", ArrowLeft: "D", Home: "H", End: "F" };
/** F1–F4：SS3 x；带修饰键时 CSI 1;m x */
const SS3_KEYS: Record<string, string> = { F1: "P", F2: "Q", F3: "R", F4: "S" };
/** CSI n ~ 一族 */
const TILDE_KEYS: Record<string, number> = { Insert: 2, Delete: 3, PageUp: 5, PageDown: 6, F5: 15, F6: 17, F7: 18, F8: 19, F9: 20, F10: 21, F11: 23, F12: 24 };

export function keyToInput(e: KeyLike, modes: Pick<TermModes, "appCursor"> = { appCursor: false }): string | null {
  if (e.metaKey) return null;
  const mod = 1 + (e.shiftKey ? 1 : 0) + (e.altKey ? 2 : 0) + (e.ctrlKey ? 4 : 0);
  const cursor = CURSOR_KEYS[e.key];
  if (cursor !== undefined) return mod > 1 ? ESC + "[1;" + mod + cursor : (modes.appCursor ? ESC + "O" : ESC + "[") + cursor;
  const ss3 = SS3_KEYS[e.key];
  if (ss3 !== undefined) return mod > 1 ? ESC + "[1;" + mod + ss3 : ESC + "O" + ss3;
  const tilde = TILDE_KEYS[e.key];
  if (tilde !== undefined) return ESC + "[" + tilde + (mod > 1 ? ";" + mod : "") + "~";
  const alt = e.altKey ? ESC : "";
  switch (e.key) {
    case "Enter":
      return alt + "\r";
    case "Backspace":
      return e.ctrlKey ? alt + "\b" : alt + "\x7f";
    case "Tab":
      return e.shiftKey ? ESC + "[Z" : alt + "\t";
    case "Escape":
      return alt + ESC;
  }
  if (e.key.length !== 1) return null;
  if (e.ctrlKey) {
    if (e.shiftKey && /^[a-z]$/i.test(e.key)) return null;
    const c = e.key.toUpperCase().charCodeAt(0);
    const code = c >= 64 && c <= 95 ? c - 64 : e.key === " " ? 0 : e.key === "?" ? 127 : -1;
    return code < 0 ? null : alt + String.fromCharCode(code);
  }
  return alt + e.key;
}

/**
 * 粘贴的文本：换行统一成回车（与在终端里敲回车一致）。程序开了括号粘贴（2004）时前后加 ESC [200~ 与 ESC [201~，
 * 让它分得清是粘贴的；粘贴内容里的 ESC 先去掉，免得里面夹带的结束标记提前结束粘贴。
 */
export function pasteToInput(text: string, modes: Pick<TermModes, "bracketedPaste"> = { bracketedPaste: false }): string {
  const body = text.replace(/\r?\n/g, "\r");
  return modes.bracketedPaste ? ESC + "[200~" + body.replaceAll(ESC, "") + ESC + "[201~" : body;
}

/** 焦点事件（程序开了 1004 才发）：获得焦点 ESC [I，失去焦点 ESC [O */
export const focusToInput = (focused: boolean): string => ESC + (focused ? "[I" : "[O");
