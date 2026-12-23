import { includesLiteral } from "../includes-literal";
/**
 * 轨 A 性能观测浮窗的几何内核（纯函数，无 DOM、无 React）：
 * - 视口安全边距钳制（防溢出）；
 * - 四角吸附：松手时落到最近的角；吸附角为持久化锚点，面板尺寸变化（折叠为徽章）或视口 resize 时据此重新落位；
 * - 自由坐标与吸附角一并持久化。
 */

export const PERF_HUD_CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export type PerfHudCorner = (typeof PERF_HUD_CORNERS)[number];

export interface PerfHudPlacement {
  /** 面板左上角相对视口的坐标（CSS px） */
  x: number;
  y: number;
  /** 吸附角；拖拽进行中的自由坐标为 null */
  corner: PerfHudCorner | null;
}

export interface HudSize {
  width: number;
  height: number;
}

export interface HudViewport {
  width: number;
  height: number;
}

/** 视口四边安全边距（已含页头 / 状态栏等壳层占用） */
export interface HudInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const DEFAULT_PERF_HUD_PLACEMENT: PerfHudPlacement = { x: 0, y: 0, corner: "bottom-right" };

export function isPerfHudCorner(value: unknown): value is PerfHudCorner {
  return includesLiteral(PERF_HUD_CORNERS, value);
}

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function bounds(size: HudSize, viewport: HudViewport, insets: HudInsets): Bounds {
  const minX = insets.left;
  const minY = insets.top;
  return {
    minX,
    minY,
    maxX: Math.max(minX, viewport.width - insets.right - size.width),
    maxY: Math.max(minY, viewport.height - insets.bottom - size.height),
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v);

/** 将面板左上角钳制在视口安全边距内。 */
export function clampHudPosition(
  pos: { x: number; y: number },
  size: HudSize,
  viewport: HudViewport,
  insets: HudInsets,
): { x: number; y: number } {
  const b = bounds(size, viewport, insets);
  return { x: round(clamp(pos.x, b.minX, b.maxX)), y: round(clamp(pos.y, b.minY, b.maxY)) };
}

/** 指定吸附角下的面板左上角坐标。 */
export function cornerPosition(
  corner: PerfHudCorner,
  size: HudSize,
  viewport: HudViewport,
  insets: HudInsets,
): { x: number; y: number } {
  const b = bounds(size, viewport, insets);
  const left = corner === "top-left" || corner === "bottom-left";
  const top = corner === "top-left" || corner === "top-right";
  return { x: round(left ? b.minX : b.maxX), y: round(top ? b.minY : b.maxY) };
}

/** 依据面板中心所在象限判定最近的吸附角。 */
export function nearestCorner(
  pos: { x: number; y: number },
  size: HudSize,
  viewport: HudViewport,
  insets: HudInsets,
): PerfHudCorner {
  const b = bounds(size, viewport, insets);
  const cx = pos.x + size.width / 2;
  const cy = pos.y + size.height / 2;
  const left = cx < (b.minX + b.maxX + size.width) / 2;
  const top = cy < (b.minY + b.maxY + size.height) / 2;
  if (top) return left ? "top-left" : "top-right";
  return left ? "bottom-left" : "bottom-right";
}

/** 松手：吸附到最近角并返回可持久化的落位。 */
export function snapToNearestCorner(
  pos: { x: number; y: number },
  size: HudSize,
  viewport: HudViewport,
  insets: HudInsets,
): PerfHudPlacement {
  const corner = nearestCorner(pos, size, viewport, insets);
  return { ...cornerPosition(corner, size, viewport, insets), corner };
}

/** 依据持久化落位解析当前位置：吸附角优先，自由坐标则重新钳制。 */
export function resolveHudPlacement(
  placement: PerfHudPlacement,
  size: HudSize,
  viewport: HudViewport,
  insets: HudInsets,
): PerfHudPlacement {
  if (placement.corner) {
    return { ...cornerPosition(placement.corner, size, viewport, insets), corner: placement.corner };
  }
  return { ...clampHudPosition(placement, size, viewport, insets), corner: null };
}
