import { clsx } from "clsx";

/** 主机连通性语义态 */
export type HostPresenceState =
  | "online"
  | "joining"
  | "reconnecting"
  | "degraded"
  | "warning"
  | "offline"
  | "maintenance"
  | "critical";

export type HostPresenceSize = "sm" | "md" | "lg";

export interface HostPresenceIndicatorProps {
  readonly state: HostPresenceState;
  readonly size?: HostPresenceSize;
  /** 提供时作为 role="img" 的无障碍名称；缺省视为装饰性（旁边已有文字） */
  readonly label?: string;
  readonly className?: string;
}

const SIZE_CLASSES: Record<HostPresenceSize, string> = {
  sm: "size-2.5",
  md: "size-3",
  lg: "size-3.5",
};

const TONE_CLASSES: Record<HostPresenceState, string> = {
  online: "text-state-success",
  joining: "text-state-info",
  reconnecting: "text-state-info",
  degraded: "text-state-warning",
  warning: "text-state-warning",
  offline: "text-fg-disabled",
  maintenance: "text-fg-tertiary",
  critical: "text-state-danger",
};

/**
 * 主机连通性专属视觉原语（信号脉搏语言，区别于服务生命周期字形）：
 * - online：双拍生命脉搏实点 + 克制外环；
 * - joining / reconnecting：单轨旋转扫描弧；
 * - degraded / warning：半满琥珀信号刻痕；
 * - offline：静默空心细环（零动效，与实心在线一眼拉开反差）；
 * - maintenance：斜切屏蔽环；
 * - critical：高对比警示实心脉冲。
 */
export function HostPresenceIndicator({
  state,
  size = "md",
  label,
  className,
}: HostPresenceIndicatorProps) {
  return (
    <span
      data-host-presence={state}
      data-presence-size={size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={clsx(
        "ac-presence relative inline-flex shrink-0 items-center justify-center",
        SIZE_CLASSES[size],
        TONE_CLASSES[state],
        className,
      )}
    >
      <svg viewBox="0 0 12 12" fill="none" className="size-full overflow-visible">
        {state === "online" ? (
          <>
            <circle
              cx="6"
              cy="6"
              r="4.75"
              stroke="currentColor"
              strokeWidth="1.2"
              className="ac-presence-pulse-ring"
            />
            <circle cx="6" cy="6" r="2.8" fill="currentColor" className="ac-presence-core" />
          </>
        ) : state === "joining" || state === "reconnecting" ? (
          <>
            <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.4" />
            <circle
              cx="6"
              cy="6"
              r="4.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="11 18"
              className="ac-presence-scan"
            />
            <circle cx="6" cy="6" r="1.45" fill="currentColor" />
          </>
        ) : state === "degraded" || state === "warning" ? (
          <>
            <circle cx="6" cy="6" r="4.4" stroke="currentColor" strokeWidth="1.35" strokeOpacity="0.45" />
            <path d="M6 1.6A4.4 4.4 0 0 1 6 10.4Z" fill="currentColor" />
            <circle cx="6" cy="6" r="1.15" fill="currentColor" />
          </>
        ) : state === "offline" ? (
          <circle cx="6" cy="6" r="4" stroke="currentColor" strokeWidth="1.5" />
        ) : state === "maintenance" ? (
          <>
            <circle cx="6" cy="6" r="4.25" stroke="currentColor" strokeWidth="1.35" />
            <path d="M3.2 8.8L8.8 3.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle
              cx="6"
              cy="6"
              r="4.75"
              stroke="currentColor"
              strokeWidth="1.3"
              className="ac-presence-critical-ring"
            />
            <circle cx="6" cy="6" r="3" fill="currentColor" className="ac-presence-critical-core" />
          </>
        )}
      </svg>
    </span>
  );
}
