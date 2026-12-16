import type { TermModes } from "./screen";

/**
 * 鼠标 → 发给终端的序列（SGR 编码，ESC [ < 键;列;行 M|m）。程序没开鼠标上报（1000 / 1002 / 1003）或没开 SGR 编码（1006）时返回 null。
 * 键：0 左、1 中、2 右、64 滚轮向上、65 滚轮向下；加 4 Shift、8 Alt、16 Ctrl、32 移动。列、行从 0 起。
 */
export interface MouseLike {
  kind: "down" | "up" | "move" | "wheel";
  /** 0 左、1 中、2 右（滚轮用 wheel 的 up / down）；move 没按键时用 null */
  button: 0 | 1 | 2 | null;
  /** 滚轮方向，kind 为 wheel 时有 */
  wheel?: "up" | "down";
  col: number;
  row: number;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
}

export function mouseToInput(e: MouseLike, modes: Pick<TermModes, "mouse" | "mouseSgr">): string | null {
  if (modes.mouse === 0 || !modes.mouseSgr) return null;
  if (e.kind === "move" && (modes.mouse === 1000 || (modes.mouse === 1002 && e.button === null))) return null;
  const base = e.kind === "wheel" ? (e.wheel === "up" ? 64 : 65) : (e.button ?? 3);
  const code = base + (e.shiftKey ? 4 : 0) + (e.altKey ? 8 : 0) + (e.ctrlKey ? 16 : 0) + (e.kind === "move" ? 32 : 0);
  return "\x1b[<" + code + ";" + (e.col + 1) + ";" + (e.row + 1) + (e.kind === "up" ? "m" : "M");
}

/** 备用屏上程序没开鼠标上报时，滚轮当方向键（less、man 这类用滚轮翻页）：每格三下 */
export function wheelToArrows(direction: "up" | "down", appCursor: boolean): string {
  return ((appCursor ? "\x1bO" : "\x1b[") + (direction === "up" ? "A" : "B")).repeat(3);
}
