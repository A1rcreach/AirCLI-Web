import { clsx } from "clsx";

export type HairlineMeterSize = "xs" | "sm";

export type HairlineMeterTone =
  | "auto"
  | "cpu"
  | "memory"
  | "disk"
  | "network"
  | "accent"
  | "success"
  | "warning"
  | "danger";

export interface HairlineMeterProps {
  /** 百分比数值（0~100）；缺省或 NaN 时自动呈现无数据/离线态 */
  readonly value?: number;
  /** 轨道高度：xs = 2.5px（默认精致极细），sm = 3px */
  readonly size?: HairlineMeterSize;
  /** 语义色调；auto 时按阈值自动映射（<75 极光青蓝，75~89 暖琥珀，>=90 珊瑚红） */
  readonly tone?: HairlineMeterTone;
  /** 是否渲染末端星芒微光点与活跃流光扫过（暗色与 Liquid Glass 下呈珠宝级质感，浅色下柔和克制） */
  readonly glow?: boolean;
  /** 显式离线/不可用态 */
  readonly offline?: boolean;
  /** 无障碍标签 */
  readonly label?: string;
  readonly className?: string;
}

interface ToneVisual {
  readonly gradient: string;
  readonly tipColor: string;
}

const TONE_MAP: Readonly<Record<Exclude<HairlineMeterTone, "auto">, ToneVisual>> = {
  accent: {
    gradient: "linear-gradient(90deg, var(--color-accent-solid) 0%, var(--color-accent-text) 100%)",
    tipColor: "var(--color-accent-text)",
  },
  cpu: {
    gradient: "linear-gradient(90deg, var(--color-accent-solid) 0%, var(--color-info) 100%)",
    tipColor: "var(--color-info)",
  },
  memory: {
    gradient: "linear-gradient(90deg, var(--color-accent-solid) 0%, var(--color-decor-warm) 100%)",
    tipColor: "var(--color-decor-warm)",
  },
  disk: {
    gradient: "linear-gradient(90deg, var(--color-warning) 0%, color-mix(in oklab, var(--color-warning) 72%, var(--color-text-primary)) 100%)",
    tipColor: "var(--color-warning)",
  },
  network: {
    gradient: "linear-gradient(90deg, var(--color-info) 0%, var(--color-success) 100%)",
    tipColor: "var(--color-success)",
  },
  success: {
    gradient: "linear-gradient(90deg, var(--color-success) 0%, color-mix(in oklab, var(--color-success) 75%, var(--color-text-primary)) 100%)",
    tipColor: "var(--color-success)",
  },
  warning: {
    gradient: "linear-gradient(90deg, var(--color-warning) 0%, color-mix(in oklab, var(--color-warning) 76%, var(--color-text-primary)) 100%)",
    tipColor: "var(--color-warning)",
  },
  danger: {
    gradient: "linear-gradient(90deg, var(--color-danger) 0%, color-mix(in oklab, var(--color-danger) 78%, var(--color-text-primary)) 100%)",
    tipColor: "var(--color-danger)",
  },
};

function resolveTone(tone: HairlineMeterTone, value: number): ToneVisual {
  if (tone !== "auto") return TONE_MAP[tone];
  if (value >= 90) return TONE_MAP.danger;
  if (value >= 75) return TONE_MAP.warning;
  return TONE_MAP.cpu;
}

/**
 * 极细精致进度条（2.5px / 3px）：
 * - 半透明玻璃底轨 + 语义渐变填充 + 克制流光扫过 + 末端呼吸星芒微光点；
 * - 无数据或离线态自动回退为完全静止的柔和虚线暗轨，保留完整 ARIA progressbar 语义。
 */
export function HairlineMeter({
  value,
  size = "xs",
  tone = "auto",
  glow = true,
  offline = false,
  label,
  className,
}: HairlineMeterProps) {
  const hasValue = !offline && typeof value === "number" && Number.isFinite(value);
  const clamped = hasValue ? Math.max(0, Math.min(100, value)) : 0;
  const visual = resolveTone(tone, clamped);
  const trackHeight = size === "sm" ? "h-[3px]" : "h-[2.5px]";

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={hasValue ? Math.round(clamped * 10) / 10 : undefined}
      data-state={hasValue ? "active" : "offline"}
      className={clsx("relative flex w-full items-center py-1", className)}
    >
      <div
        className={clsx(
          "relative w-full overflow-visible rounded-full",
          trackHeight,
          hasValue
            ? "bg-line-subtle/80"
            : "border-t border-dashed border-line-subtle/90 bg-transparent",
        )}
      >
        {hasValue ? (
          <div
            className="relative h-full rounded-full transition-[width] duration-normal ease-out"
            style={{
              width: `${clamped}%`,
              backgroundImage: visual.gradient,
            }}
          >
            {glow && clamped > 2 ? (
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
              >
                <span
                  className="ac-meter-shimmer block h-full w-2/5 rounded-full"
                  style={{ backgroundImage: "var(--meter-shimmer)" }}
                />
              </span>
            ) : null}
            {glow && clamped > 0 ? (
              <span
                aria-hidden
                className="ac-meter-tip pointer-events-none absolute top-1/2 right-0 rounded-full"
                style={{
                  width: size === "sm" ? "4.5px" : "3.5px",
                  height: size === "sm" ? "4.5px" : "3.5px",
                  backgroundColor: visual.tipColor,
                  boxShadow: `0 0 6px 1px color-mix(in oklab, ${visual.tipColor} 55%, transparent)`,
                }}
              />
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
