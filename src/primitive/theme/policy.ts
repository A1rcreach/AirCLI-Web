import { getRenderCapability } from "../render";
import { isMotionReduced } from "../reduced-motion";
import type {
  DocumentWithViewTransition,
  ThemeTransitionChannel,
  ThemeTransitionGeometry,
  ThemeTransitionOrigin,
  ThemeTransitionPolicyInput,
} from "./types";

/** 统一电影感丝绸揭幕缓动曲线（与 tokens.css --motion-ease-out 同源）。 */
export const THEME_TRANSITION_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

/** 默认主题切换时长（ms）。 */
export const DEFAULT_THEME_TRANSITION_DURATION_MS = 520;

/** 检测文档是否支持原生 View Transitions API。 */
export function supportsNativeViewTransition(doc?: DocumentWithViewTransition | null): boolean {
  const target = doc ?? (typeof document !== "undefined" ? (document as DocumentWithViewTransition) : null);
  return typeof target?.startViewTransition === "function";
}

/** 检测 Layer 3 硬下限是否已挂起极光着色器（<html data-aurora-suspended="true">）。 */
export function isAuroraSuspendedRoot(doc?: Pick<Document, "documentElement"> | null): boolean {
  const target = doc ?? (typeof document !== "undefined" ? document : null);
  return target?.documentElement?.dataset.auroraSuspended === "true";
}

/**
 * 能力探测驱动的分层通道决策：
 * 1. prefers-reduced-motion / [data-motion="reduce"] / Layer 3 极光硬下限挂起 / Tier 0 硬件上限 → instant
 * 2. 原生 View Transitions API 可用 → view-transition
 * 3. 其余浏览器环境 → silk-fallback
 */
export function resolveThemeTransitionChannel(
  input: ThemeTransitionPolicyInput = {},
  doc?: DocumentWithViewTransition | null,
): ThemeTransitionChannel {
  const reducedMotion = input.reducedMotion ?? isMotionReduced();
  const auroraSuspended = input.auroraSuspended ?? isAuroraSuspendedRoot(doc);
  const capability = input.capability ?? getRenderCapability();
  const tier0Degraded =
    capability.maxMaterialTier === 0 || input.materialTierCeiling === 0;

  if (reducedMotion || auroraSuspended || tier0Degraded) {
    return "instant";
  }

  const supportsVT = input.supportsViewTransition ?? supportsNativeViewTransition(doc);
  return supportsVT ? "view-transition" : "silk-fallback";
}

/**
 * 离屏预计算极光丝绸揭幕几何参数：
 * - 有点击/触发坐标时：从触发点向最远视口角展开，确保方向扫光自然源自按钮；
 * - 无点击源时（命令面板、快捷键、系统偏好变更）：默认右上 → 左下对角线（135°）扫光揭幕。
 */
export function computeTransitionGeometry(
  origin: ThemeTransitionOrigin | null | undefined,
  viewport: { readonly width: number; readonly height: number },
): ThemeTransitionGeometry {
  const width = Math.max(1, Number.isFinite(viewport.width) ? viewport.width : 1440);
  const height = Math.max(1, Number.isFinite(viewport.height) ? viewport.height : 900);

  if (
    origin &&
    Number.isFinite(origin.x) &&
    Number.isFinite(origin.y) &&
    (origin.x > 0 || origin.y > 0)
  ) {
    const x = Math.min(width, Math.max(0, origin.x));
    const y = Math.min(height, Math.max(0, origin.y));
    const dx = x >= width / 2 ? -x : width - x;
    const dy = y >= height / 2 ? -y : height - y;
    const maxRadiusPx = Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y)));
    const angleDeg = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360);
    return {
      originX: Math.round(x),
      originY: Math.round(y),
      originXPercent: Number(((x / width) * 100).toFixed(2)),
      originYPercent: Number(((y / height) * 100).toFixed(2)),
      maxRadiusPx,
      angleDeg,
      fromDiagonal: false,
    };
  }

  return {
    originX: Math.round(width),
    originY: 0,
    originXPercent: 100,
    originYPercent: 0,
    maxRadiusPx: Math.ceil(Math.hypot(width, height)),
    angleDeg: 135,
    fromDiagonal: true,
  };
}

/** 从鼠标点击或键盘激活事件中提取触发坐标（键盘触发时回落到目标元素中心点）。 */
export function extractOriginFromEvent(
  event?: {
    readonly clientX?: number;
    readonly clientY?: number;
    readonly currentTarget?: EventTarget | null;
  } | null,
): ThemeTransitionOrigin | undefined {
  if (!event) return undefined;
  const { clientX, clientY, currentTarget } = event;
  if (
    typeof clientX === "number" &&
    typeof clientY === "number" &&
    Number.isFinite(clientX) &&
    Number.isFinite(clientY) &&
    (clientX !== 0 || clientY !== 0)
  ) {
    return { x: clientX, y: clientY };
  }
  if (currentTarget && typeof (currentTarget as Element).getBoundingClientRect === "function") {
    const rect = (currentTarget as Element).getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }
  return undefined;
}
