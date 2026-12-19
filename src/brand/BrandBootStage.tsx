import { useId } from "react";
import { clsx } from "clsx";
import { BrandWordmark } from "./BrandWordmark";

export interface BrandBootStageProps {
  /** 启动/认证/重连说明文案 */
  caption?: string;
  reduced?: boolean;
  className?: string;
}

/**
 * L1 品牌启动舞台（BrandBootStage）：
 * 全屏启动、认证切换与断线重连场景：光带汇聚 → 轨道描线 → 四角星脉冲点亮。
 */
export function BrandBootStage({ caption, reduced = false, className }: BrandBootStageProps) {
  const uid = "bs" + useId().replace(/[^a-zA-Z0-9]/g, "");

  return (
    <div
      role="status"
      aria-live="polite"
      data-brand-loader="boot"
      data-state={reduced ? "reduced" : "active"}
      className={clsx(
        "surface-stage material-contour relative flex min-h-56 w-full flex-col items-center justify-center gap-4 overflow-hidden rounded-xl border border-line-subtle px-6 py-10",
        className,
      )}
    >
      <svg
        width="240"
        height="128"
        viewBox="0 0 240 128"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ filter: "drop-shadow(0 0 20px var(--brand-star-glow))" }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-boot`} x1="36" y1="108" x2="204" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--brand-ribbon-start)" />
            <stop offset="50%" stopColor="var(--brand-ribbon-mid)" />
            <stop offset="100%" stopColor="var(--brand-highlight)" />
          </linearGradient>
        </defs>

        {/* 光带 A 汇聚 */}
        <path
          d="M54 102 C82 88, 98 24, 120 24 C140 24, 152 88, 182 102"
          stroke={`url(#${uid}-boot)`}
          strokeWidth="3.2"
          strokeLinecap="round"
          className="ac-boot-ribbon"
        />

        {/* 轨道描线 */}
        <ellipse
          cx="120"
          cy="66"
          rx="86"
          ry="28"
          transform="rotate(-16 120 66)"
          stroke="var(--brand-orbit-line)"
          strokeWidth="1.4"
          strokeDasharray="260"
          className="ac-boot-orbit"
        />

        {/* 四角星脉冲点亮 */}
        <path
          d="M120 48 L124.4 59.6 L136 64 L124.4 68.4 L120 80 L115.6 68.4 L104 64 L115.6 59.6 Z"
          fill="var(--brand-highlight)"
          className="ac-boot-star"
        />
      </svg>

      <div className="flex flex-col items-center gap-2">
        <BrandWordmark size={16} />
        {caption ? <p className="font-mono text-xs tracking-caps text-fg-tertiary">{caption}</p> : null}
      </div>
    </div>
  );
}
