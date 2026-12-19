import { useEffect, useId, useState } from "react";
import { clsx } from "clsx";

export interface OrbitalLoaderProps {
  /** 像素尺寸，推荐 40–64 */
  size?: number;
  /** 超过 400ms 后渐显的状态说明 */
  label?: string;
  /** 延迟出现毫秒数（默认 0；异步路由/区块可传 150 防闪烁） */
  delayMs?: number;
  reduced?: boolean;
  className?: string;
}

/**
 * L2 品牌区块加载（OrbitalLoader）：
 * 双轨反向精密旋转 + 中心四角星呼吸光晕；颜色完全消费 --brand-* 令牌。
 */
export function OrbitalLoader({ size = 48, label, delayMs = 0, reduced = false, className }: OrbitalLoaderProps) {
  const uid = "ol" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [visible, setVisible] = useState(delayMs <= 0);
  const [showLabel, setShowLabel] = useState(delayMs <= 0 && Boolean(label));

  useEffect(() => {
    if (delayMs <= 0) return;
    const t = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(t);
  }, [delayMs]);

  useEffect(() => {
    if (!label || delayMs <= 0) return;
    const t = setTimeout(() => setShowLabel(true), Math.max(400, delayMs));
    return () => clearTimeout(t);
  }, [label, delayMs]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label ?? "Loading"}
      data-brand-loader="orbital"
      data-state={reduced ? "reduced" : "active"}
      className={clsx("inline-flex flex-col items-center justify-center gap-2.5", className)}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ filter: "drop-shadow(0 0 12px var(--brand-star-glow))" }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-ring`} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--brand-ribbon-start)" />
            <stop offset="55%" stopColor="var(--brand-ribbon-mid)" />
            <stop offset="100%" stopColor="var(--brand-highlight)" />
          </linearGradient>
        </defs>

        {/* 外层轨道（顺时针） */}
        <g className="ac-brand-orbit-a">
          <ellipse
            cx="32"
            cy="32"
            rx="26"
            ry="13"
            transform="rotate(-24 32 32)"
            stroke={`url(#${uid}-ring)`}
            strokeWidth="1.6"
            strokeDasharray="112 34"
            strokeLinecap="round"
          />
        </g>

        {/* 内层轨道（逆时针） */}
        <g className="ac-brand-orbit-b">
          <ellipse
            cx="32"
            cy="32"
            rx="19"
            ry="9.5"
            transform="rotate(36 32 32)"
            stroke="var(--brand-orbit-line)"
            strokeWidth="1.35"
            strokeDasharray="74 28"
            strokeLinecap="round"
          />
        </g>

        {/* 中心四角星呼吸 */}
        <path
          d="M32 22 L34.6 29.4 L42 32 L34.6 34.6 L32 42 L29.4 34.6 L22 32 L29.4 29.4 Z"
          fill="var(--brand-highlight)"
          className="ac-brand-star-breathe"
        />
      </svg>
      {label && showLabel ? <span className="font-mono text-xs tracking-caps text-fg-tertiary">{label}</span> : null}
    </div>
  );
}
