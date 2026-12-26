import { useId, useRef, type ReactNode } from "react";
import { clsx } from "clsx";
import { useOpticalArcTween } from "../../primitive/motion";
import { MetricFlow } from "./MetricFlow";

export type OpticalRingTone = "cpu" | "memory" | "disk" | "warning" | "danger" | "accent";

export interface OpticalRingGaugeProps {
  /** 指标标题（如 CPU / 内存 / 磁盘） */
  readonly label: string;
  /** 0–100 百分比；undefined 表示离线或暂无采样 */
  readonly value: number | undefined;
  /** 底部副说明（如 8.4 GiB / 16.0 GiB 或 负载 1.51） */
  readonly subtext?: ReactNode;
  /** 语义色调 */
  readonly tone?: OpticalRingTone;
  /** 是否离线：离线呈静谧虚线暗环，零呼吸动效 */
  readonly offline?: boolean;
  /** 外径（默认 116px） */
  readonly size?: number;
  readonly className?: string;
}

function toneStrokeVars(tone: OpticalRingTone): { start: string; end: string; glow: string } {
  switch (tone) {
    case "danger":
      return {
        start: "var(--color-danger)",
        end: "var(--color-warning)",
        glow: "var(--color-danger)",
      };
    case "warning":
      return {
        start: "var(--color-warning)",
        end: "var(--brand-highlight)",
        glow: "var(--color-warning)",
      };
    case "memory":
      return {
        start: "var(--brand-ribbon-mid)",
        end: "var(--brand-ribbon-end)",
        glow: "var(--brand-ribbon-mid)",
      };
    case "disk":
      return {
        start: "var(--color-info)",
        end: "var(--brand-highlight)",
        glow: "var(--color-info)",
      };
    case "cpu":
    case "accent":
    default:
      return {
        start: "var(--brand-ribbon-start)",
        end: "var(--brand-ribbon-end)",
        glow: "var(--brand-highlight)",
      };
  }
}

/**
 * 精密光学弧形仪表（OpticalRingGauge）：
 * - 260° 开放式精密天文弧环，极细凹槽玻璃底轨 + 发光极光渐变弧线（GSAP 时间轴绘制）+ 弧端星芒呼吸光珠；
 * - 中心读数使用 MetricFlow 精密滚转数字，零宽度抖动；
 * - 全部颜色走语义 CSS 变量，组件零硬编码色值；离线呈静谧虚线暗环，零持续动画。
 */
export function OpticalRingGauge({
  label,
  value,
  subtext,
  tone = "accent",
  offline = false,
  size = 116,
  className,
}: OpticalRingGaugeProps) {
  const uid = "org" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const arcRef = useRef<SVGCircleElement>(null);
  const clamped = value === undefined || !Number.isFinite(value) ? undefined : Math.max(0, Math.min(100, value));
  const active = !offline && clamped !== undefined;

  const r = 44;
  const cx = 56;
  const cy = 56;
  const circumference = 2 * Math.PI * r;
  const arcFraction = 260 / 360;
  const arcLength = circumference * arcFraction;
  const fillLength = active ? (arcLength * clamped) / 100 : 0;
  const strokeDashoffset = arcLength - fillLength;

  useOpticalArcTween(arcRef, strokeDashoffset, arcLength, active);

  const startAngleDeg = 140;
  const sweepDeg = active ? (260 * clamped) / 100 : 0;
  const tipAngleRad = ((startAngleDeg + sweepDeg) * Math.PI) / 180;
  const tipX = cx + r * Math.cos(tipAngleRad);
  const tipY = cy + r * Math.sin(tipAngleRad);

  const colors = toneStrokeVars(tone);
  const isCompact = size <= 82;

  return (
    <div
      data-optical-ring={tone}
      data-state={active ? "active" : "offline"}
      className={clsx("flex flex-col items-center text-center", className)}
    >
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox="0 0 112 112"
          fill="none"
          aria-hidden="true"
          className="overflow-visible"
        >
          <defs>
            <linearGradient id={`${uid}-grad`} x1="12" y1="96" x2="100" y2="16" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={colors.start} />
              <stop offset="100%" stopColor={colors.end} />
            </linearGradient>
            <filter id={`${uid}-glow`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* 精密玻璃底轨 */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            stroke="var(--color-border-default)"
            strokeOpacity={offline ? 0.45 : 0.72}
            strokeWidth={isCompact ? 5.2 : 3.5}
            strokeLinecap="round"
            strokeDasharray={offline ? "3 6" : `${arcLength} ${circumference}`}
            transform={`rotate(${startAngleDeg} ${cx} ${cy})`}
          />

          {/* 发光极光弧线（GSAP 光学补间驱动） */}
          {active ? (
            <circle
              ref={arcRef}
              cx={cx}
              cy={cy}
              r={r}
              stroke={`url(#${uid}-grad)`}
              strokeWidth={isCompact ? 5.8 : 4}
              strokeLinecap="round"
              strokeDasharray={`${arcLength} ${circumference}`}
              strokeDashoffset={strokeDashoffset}
              transform={`rotate(${startAngleDeg} ${cx} ${cy})`}
              filter={`url(#${uid}-glow)`}
            />
          ) : null}

          {/* 弧端呼吸星芒光珠 */}
          {active && clamped > 0.5 ? (
            <g transform={`translate(${tipX.toFixed(2)} ${tipY.toFixed(2)})`}>
              <circle r={5.5} fill={colors.glow} opacity={0.35} className="ac-ring-tip-breathe" />
              <circle r={2.6} fill="var(--color-text-on-accent)" />
            </g>
          ) : null}
        </svg>

        {/* 中心锐利主读数（MetricFlow 精密数字滚转） */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-1">
          <span className={clsx("font-mono font-semibold tracking-tight tabular-nums text-fg", isCompact ? "text-xs leading-none" : "text-xl")}>
            <MetricFlow value={active ? clamped : undefined} decimals={1} fallback="—" />
            {active ? <span className="ml-0.5 text-2xs font-normal text-fg-tertiary">%</span> : null}
          </span>
          <span className={clsx("font-medium tracking-wide text-fg-secondary", isCompact ? "mt-0.5 text-[10px] leading-none" : "mt-0.5 text-2xs")}>{label}</span>
        </div>
      </div>

      {subtext ? (
        <p className={clsx("mt-1 truncate font-mono tabular-nums text-fg-tertiary", isCompact ? "max-w-[116px] text-[10px]" : "max-w-[144px] text-2xs")}>
          {subtext}
        </p>
      ) : null}
    </div>
  );
}
