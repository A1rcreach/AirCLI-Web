import { clsx } from "clsx";

const EDGES = ["", "border-l", "border-t compact:border-t-0 compact:border-l", "border-t border-l compact:border-t-0"];

/** 信号带第 i 格的内侧分隔线（窄屏 2 列、compact 以上 4 列；只画格子之间的线，不画外框） */
export function bandCellEdges(i: number): string {
  return clsx("border-line-subtle", EDGES[i % 4], i >= 4 && "border-t");
}
