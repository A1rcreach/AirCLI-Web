import { includesLiteral } from "../includes-literal";
/**
 * 轨 A 性能观测浮窗的几何与校验内核（纯函数，无 DOM、无 React）：
 * - 三态可辨识联合锚点模型（零冗余、零非法组合状态，跨视口尺寸与折叠态语义稳定）：
 *   - corner：四角锚点（缩放/折叠始终贴角）
 *   - edge：四边锚点 + 沿自由轴归一化比例 ratio ∈ [0, 1]（居中贴边在任意分辨率下仍保持居中）
 *   - free：双轴归一化比例 rx, ry ∈ [0, 1]（自由停放并随视口缩放平滑保位，折叠展开不越界）
 * - 弱磁吸：仅在进入安全边距 HUD_SNAP_THRESHOLD 范围内时吸附到最近边或角，否则自由停放。
 * - 严格解析：parseHudPlacement 内聚于此，不兼容旧格式，非法输入直接回落默认锚点。
 */

export const PERF_HUD_CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export type PerfHudCorner = (typeof PERF_HUD_CORNERS)[number];

export const PERF_HUD_EDGES = ["top", "right", "bottom", "left"] as const;
export type PerfHudEdge = (typeof PERF_HUD_EDGES)[number];

/** 拖入距安全边距该像素阈值内时触发边缘/角落弱磁吸 */
export const HUD_SNAP_THRESHOLD = 20;

export type PerfHudPlacement =
  | { readonly kind: "corner"; readonly corner: PerfHudCorner }
  | { readonly kind: "edge"; readonly edge: PerfHudEdge; readonly ratio: number }
  | { readonly kind: "free"; readonly rx: number; readonly ry: number };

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

export interface HudPosition {
  x: number;
  y: number;
}

export interface SnappedHudResult extends HudPosition {
  placement: PerfHudPlacement;
}

export interface HudAnchorEdges {
  readonly top: boolean;
  readonly right: boolean;
  readonly bottom: boolean;
  readonly left: boolean;
}

export const DEFAULT_PERF_HUD_PLACEMENT: PerfHudPlacement = { kind: "corner", corner: "bottom-right" };

export function isPerfHudCorner(value: unknown): value is PerfHudCorner {
  return includesLiteral(PERF_HUD_CORNERS, value);
}

export function isPerfHudEdge(value: unknown): value is PerfHudEdge {
  return includesLiteral(PERF_HUD_EDGES, value);
}

const isFiniteNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v);
const toRatio = (pos: number, min: number, max: number): number => {
  const span = max - min;
  if (span <= 0) return 0;
  return Math.round(clamp((pos - min) / span, 0, 1) * 10_000) / 10_000;
};
const fromRatio = (ratio: number, min: number, max: number): number => round(min + clamp(ratio, 0, 1) * (max - min));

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

function cornerCoords(corner: PerfHudCorner, b: Bounds): HudPosition {
  const left = corner === "top-left" || corner === "bottom-left";
  const top = corner === "top-left" || corner === "top-right";
  return { x: round(left ? b.minX : b.maxX), y: round(top ? b.minY : b.maxY) };
}

function edgeCoords(edge: PerfHudEdge, ratio: number, b: Bounds): HudPosition {
  switch (edge) {
    case "left":
      return { x: round(b.minX), y: fromRatio(ratio, b.minY, b.maxY) };
    case "right":
      return { x: round(b.maxX), y: fromRatio(ratio, b.minY, b.maxY) };
    case "top":
      return { x: fromRatio(ratio, b.minX, b.maxX), y: round(b.minY) };
    case "bottom":
      return { x: fromRatio(ratio, b.minX, b.maxX), y: round(b.maxY) };
  }
}

/** 严格校验三态联合锚点；不兼容旧格式，非法输入直接回落默认。 */
export function parseHudPlacement(value: unknown): PerfHudPlacement {
  if (!value || typeof value !== "object" || Array.isArray(value)) return DEFAULT_PERF_HUD_PLACEMENT;
  const o = value as Record<string, unknown>;
  if (o.kind === "corner" && isPerfHudCorner(o.corner)) {
    return { kind: "corner", corner: o.corner };
  }
  if (o.kind === "edge" && isPerfHudEdge(o.edge) && isFiniteNum(o.ratio) && o.ratio >= 0 && o.ratio <= 1) {
    return { kind: "edge", edge: o.edge, ratio: o.ratio };
  }
  if (o.kind === "free" && isFiniteNum(o.rx) && isFiniteNum(o.ry) && o.rx >= 0 && o.rx <= 1 && o.ry >= 0 && o.ry <= 1) {
    return { kind: "free", rx: o.rx, ry: o.ry };
  }
  return DEFAULT_PERF_HUD_PLACEMENT;
}

/** 判断两次锚点是否在语义与吸附边上完全一致（用于跳过冗余 React 状态更新）。 */
export function isSameAnchorKind(a: PerfHudPlacement, b: PerfHudPlacement): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "corner" && b.kind === "corner") return a.corner === b.corner;
  if (a.kind === "edge" && b.kind === "edge") return a.edge === b.edge;
  return true;
}

/** 返回当前锚点紧贴的安全边集合（供拖拽磁吸视觉指示使用）。 */
export function anchorEdges(placement: PerfHudPlacement): HudAnchorEdges {
  if (placement.kind === "corner") {
    return {
      top: placement.corner === "top-left" || placement.corner === "top-right",
      bottom: placement.corner === "bottom-left" || placement.corner === "bottom-right",
      left: placement.corner === "top-left" || placement.corner === "bottom-left",
      right: placement.corner === "top-right" || placement.corner === "bottom-right",
    };
  }
  if (placement.kind === "edge") {
    return {
      top: placement.edge === "top",
      bottom: placement.edge === "bottom",
      left: placement.edge === "left",
      right: placement.edge === "right",
    };
  }
  return { top: false, right: false, bottom: false, left: false };
}

/** 将面板左上角钳制在视口安全边距内。 */
export function clampHudPosition(
  pos: HudPosition,
  size: HudSize,
  viewport: HudViewport,
  insets: HudInsets,
): HudPosition {
  const b = bounds(size, viewport, insets);
  return { x: round(clamp(pos.x, b.minX, b.maxX)), y: round(clamp(pos.y, b.minY, b.maxY)) };
}

/** 指定吸附角下的面板左上角坐标。 */
export function cornerPosition(
  corner: PerfHudCorner,
  size: HudSize,
  viewport: HudViewport,
  insets: HudInsets,
): HudPosition {
  return cornerCoords(corner, bounds(size, viewport, insets));
}

/**
 * 自由停放 + 边缘/角落弱磁吸：
 * - 先钳制在安全边距内；
 * - 任一轴距安全边距 ≤ threshold 时吸附到较近一侧；
 * - 双轴同时命中为 corner，单轴命中为 edge（归一化 ratio），都未命中则保持 free（归一化 rx, ry）。
 */
export function snapHudPlacement(
  pos: HudPosition,
  size: HudSize,
  viewport: HudViewport,
  insets: HudInsets,
  threshold: number = HUD_SNAP_THRESHOLD,
): SnappedHudResult {
  const b = bounds(size, viewport, insets);
  const x = round(clamp(pos.x, b.minX, b.maxX));
  const y = round(clamp(pos.y, b.minY, b.maxY));

  const dLeft = x - b.minX;
  const dRight = b.maxX - x;
  const dTop = y - b.minY;
  const dBottom = b.maxY - y;

  const snapX: "left" | "right" | null =
    dLeft <= threshold && dLeft <= dRight ? "left" : dRight <= threshold ? "right" : null;
  const snapY: "top" | "bottom" | null =
    dTop <= threshold && dTop <= dBottom ? "top" : dBottom <= threshold ? "bottom" : null;

  if (snapX !== null && snapY !== null) {
    const corner: PerfHudCorner =
      snapY === "top" ? (snapX === "left" ? "top-left" : "top-right") : snapX === "left" ? "bottom-left" : "bottom-right";
    return { ...cornerCoords(corner, b), placement: { kind: "corner", corner } };
  }

  if (snapX !== null) {
    const ratio = toRatio(y, b.minY, b.maxY);
    return { ...edgeCoords(snapX, ratio, b), placement: { kind: "edge", edge: snapX, ratio } };
  }

  if (snapY !== null) {
    const ratio = toRatio(x, b.minX, b.maxX);
    return { ...edgeCoords(snapY, ratio, b), placement: { kind: "edge", edge: snapY, ratio } };
  }

  const rx = toRatio(x, b.minX, b.maxX);
  const ry = toRatio(y, b.minY, b.maxY);
  return { x: fromRatio(rx, b.minX, b.maxX), y: fromRatio(ry, b.minY, b.maxY), placement: { kind: "free", rx, ry } };
}

/** 依据持久化锚点解析当前整数像素坐标（尺寸变化或视口 resize 后保持锚定比例且绝不越界）。 */
export function resolveHudPlacement(
  placement: PerfHudPlacement,
  size: HudSize,
  viewport: HudViewport,
  insets: HudInsets,
): HudPosition {
  const b = bounds(size, viewport, insets);
  if (placement.kind === "corner") return cornerCoords(placement.corner, b);
  if (placement.kind === "edge") return edgeCoords(placement.edge, placement.ratio, b);
  return {
    x: fromRatio(placement.rx, b.minX, b.maxX),
    y: fromRatio(placement.ry, b.minY, b.maxY),
  };
}
