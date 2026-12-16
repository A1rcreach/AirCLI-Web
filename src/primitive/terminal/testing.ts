import type { TermScreen } from "./screen";

/** 屏幕（最后 rows 行）的文字，每行去掉行尾空格 */
export function screenText(screen: TermScreen): string[] {
  return screen.lines.slice(screen.lines.length - screen.rows).map((l) => l.map((c) => c.ch).join("").trimEnd());
}
