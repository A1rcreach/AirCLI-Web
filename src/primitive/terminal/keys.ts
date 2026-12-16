/**
 * 按键 → 发给终端的字节（xterm 的常用序列）：可打印字符原样；回车 CR、退格 DEL、Tab、Esc；方向键 CSI A–D；
 * Home / End / Insert / Delete / PageUp / PageDown；F1–F12；Ctrl+字母 是 0x01–0x1a（Ctrl+[ \\ ] ^ _ 与空格照 ASCII）；Alt+键 前面加 ESC。
 * 认不得的键返回 null（交给浏览器，例如 Ctrl+Shift+C 复制）。
 */
export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

const SPECIAL: Record<string, string> = {
  Enter: "\r",
  Backspace: "\x7f",
  Tab: "\t",
  Escape: "\x1b",
  ArrowUp: "\x1b[A",
  ArrowDown: "\x1b[B",
  ArrowRight: "\x1b[C",
  ArrowLeft: "\x1b[D",
  Home: "\x1b[H",
  End: "\x1b[F",
  Insert: "\x1b[2~",
  Delete: "\x1b[3~",
  PageUp: "\x1b[5~",
  PageDown: "\x1b[6~",
  F1: "\x1bOP",
  F2: "\x1bOQ",
  F3: "\x1bOR",
  F4: "\x1bOS",
  F5: "\x1b[15~",
  F6: "\x1b[17~",
  F7: "\x1b[18~",
  F8: "\x1b[19~",
  F9: "\x1b[20~",
  F10: "\x1b[21~",
  F11: "\x1b[23~",
  F12: "\x1b[24~",
};

export function keyToInput(e: KeyLike): string | null {
  if (e.metaKey) return null;
  if (e.key === "Tab" && e.shiftKey) return "\x1b[Z";
  const special = SPECIAL[e.key];
  if (special !== undefined) return e.altKey ? "\x1b" + special : special;
  if (e.key.length !== 1) return null;
  if (e.ctrlKey) {
    if (e.shiftKey && /^[a-z]$/i.test(e.key)) return null;
    const c = e.key.toUpperCase().charCodeAt(0);
    const code = c >= 64 && c <= 95 ? c - 64 : e.key === " " ? 0 : e.key === "?" ? 127 : -1;
    if (code < 0) return null;
    return (e.altKey ? "\x1b" : "") + String.fromCharCode(code);
  }
  return e.altKey ? "\x1b" + e.key : e.key;
}

/** 粘贴的文本：换行统一成回车（与在终端里敲回车一致） */
export function pasteToInput(text: string): string {
  return text.replace(/\r?\n/g, "\r");
}
