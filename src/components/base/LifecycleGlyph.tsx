import { clsx } from "clsx";

/** 服务 / 任务生命周期语义态 */
export type LifecycleState =
  | "running"
  | "active"
  | "starting"
  | "reloading"
  | "deploying"
  | "degraded"
  | "failed"
  | "crashed"
  | "stopped"
  | "exited"
  | "draining"
  | "unknown";

export type LifecycleGlyphSize = "sm" | "md" | "lg";

export interface LifecycleGlyphProps {
  readonly state: LifecycleState;
  readonly size?: LifecycleGlyphSize;
  /** 提供时作为 role="img" 的无障碍名称；缺省视为装饰性（旁边已有文字） */
  readonly label?: string;
  readonly className?: string;
}

const SIZE_CLASSES: Record<LifecycleGlyphSize, string> = {
  sm: "size-2.5",
  md: "size-3",
  lg: "size-3.5",
};

const TONE_CLASSES: Record<LifecycleState, string> = {
  running: "text-state-success",
  active: "text-state-success",
  starting: "text-state-info",
  reloading: "text-state-info",
  deploying: "text-state-info",
  degraded: "text-state-warning",
  failed: "text-state-danger",
  crashed: "text-state-danger",
  stopped: "text-fg-tertiary",
  exited: "text-fg-tertiary",
  draining: "text-state-warning",
  unknown: "text-fg-disabled",
};

/**
 * 服务 / 任务生命周期专属 12×12 精密几何字形（色弱友好，彻底区分于主机连通性圆点）：
 * - running / active：圆角实心运行态；
 * - starting / reloading / deploying：双半弧顺时针精密旋转环；
 * - degraded：缺口警告菱形；
 * - failed / crashed：锐利警示菱形 + 断开交叉；
 * - stopped / exited：居中静止空心方框；
 * - draining：向下收敛虚线方框。
 */
export function LifecycleGlyph({
  state,
  size = "md",
  label,
  className,
}: LifecycleGlyphProps) {
  return (
    <span
      data-lifecycle-glyph={state}
      data-lifecycle-size={size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={clsx(
        "ac-lifecycle relative inline-flex shrink-0 items-center justify-center",
        SIZE_CLASSES[size],
        TONE_CLASSES[state],
        className,
      )}
    >
      <svg viewBox="0 0 12 12" fill="none" className="size-full overflow-visible">
        {state === "running" || state === "active" ? (
          <rect x="2.25" y="2.25" width="7.5" height="7.5" rx="2.35" fill="currentColor" />
        ) : state === "starting" || state === "reloading" || state === "deploying" ? (
          <g className="ac-lifecycle-spin">
            <path
              d="M6 1.75A4.25 4.25 0 0 1 10.12 4.95"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M6 10.25A4.25 4.25 0 0 1 1.88 7.05"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </g>
        ) : state === "degraded" ? (
          <>
            <path
              d="M6 1.5L10.5 6L6 10.5L1.5 6L4.1 3.4"
              stroke="currentColor"
              strokeWidth="1.45"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="6" cy="6" r="1.25" fill="currentColor" />
          </>
        ) : state === "failed" || state === "crashed" ? (
          <>
            <path
              d="M6 1.35L10.65 6L6 10.65L1.35 6Z"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M4.5 4.5L7.5 7.5M7.5 4.5L4.5 7.5"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          </>
        ) : state === "stopped" || state === "exited" ? (
          <rect
            x="2.65"
            y="2.65"
            width="6.7"
            height="6.7"
            rx="1.25"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        ) : state === "draining" ? (
          <>
            <rect
              x="2.25"
              y="2.25"
              width="7.5"
              height="7.5"
              rx="1.5"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeDasharray="2.2 1.8"
            />
            <path
              d="M4.3 5.2L6 7L7.7 5.2"
              stroke="currentColor"
              strokeWidth="1.35"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <circle
            cx="6"
            cy="6"
            r="3.8"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeDasharray="1.8 2"
          />
        )}
      </svg>
    </span>
  );
}
