import { useId } from "react";
import { clsx } from "clsx";

export interface BrandAuroraMarkProps {
  /** 视觉尺寸（像素），推荐 56–160，用于登录舞台、启动页、空状态等大舞台场景 */
  size?: number;
  className?: string;
  label?: string;
}

/**
 * AirCreach 展示态流体极光标志（BrandAuroraMark）：
 * 源自品牌视觉板主标：三段极光流体光带构成 A 字空间折返 + 轨道星芒 + 边缘冷光高光。
 * 100% 消费 --brand-* CSS 语义变量，切主题瞬间换色换光感。
 */
export function BrandAuroraMark({ size = 88, className, label }: BrandAuroraMarkProps) {
  const uid = "ba" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const width = Math.round(size * 1.32);

  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-brand-mark="aurora"
      className={clsx("inline-flex shrink-0 items-center justify-center leading-none", className)}
      style={{ filter: "drop-shadow(0 0 18px var(--brand-star-glow))" }}
    >
      <svg
        width={width}
        height={size}
        viewBox="0 0 160 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-a`} x1="16" y1="102" x2="128" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--brand-ribbon-start)" />
            <stop offset="52%" stopColor="var(--brand-ribbon-mid)" />
            <stop offset="100%" stopColor="var(--brand-ribbon-end)" />
          </linearGradient>
          <linearGradient id={`${uid}-b`} x1="22" y1="68" x2="144" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--brand-ribbon-start)" stopOpacity="0.18" />
            <stop offset="48%" stopColor="var(--brand-highlight)" stopOpacity="0.92" />
            <stop offset="100%" stopColor="var(--brand-ribbon-mid)" stopOpacity="0.22" />
          </linearGradient>
          <linearGradient id={`${uid}-fill`} x1="50" y1="16" x2="112" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--brand-highlight)" stopOpacity="0.34" />
            <stop offset="55%" stopColor="var(--brand-ribbon-mid)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--brand-ribbon-start)" stopOpacity="0.06" />
          </linearGradient>
        </defs>

        {/* 外层轨道光环 */}
        <ellipse
          cx="80"
          cy="66"
          rx="66"
          ry="24"
          transform="rotate(-17 80 66)"
          stroke="var(--brand-orbit-line)"
          strokeWidth="1.15"
        />

        {/* 半透明极光玻璃丝带面 */}
        <path
          d="M24 96 C44 82, 62 20, 82 18 C98 16, 108 76, 126 98 C108 88, 94 42, 80 42 C64 42, 48 88, 24 96 Z"
          fill={`url(#${uid}-fill)`}
        />

        {/* 主光带 A 折返曲线 */}
        <path
          d="M20 96 C46 84, 62 18, 82 18 C100 18, 106 84, 128 96"
          stroke={`url(#${uid}-a)`}
          strokeWidth="4.2"
          strokeLinecap="round"
        />

        {/* 贯穿光带丝线（高光棱线） */}
        <path
          d="M14 78 C46 56, 86 54, 134 86"
          stroke={`url(#${uid}-b)`}
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* 右侧主四角星芒 */}
        <path
          d="M132 54 L134.8 61.2 L142 64 L134.8 66.8 L132 74 L129.2 66.8 L122 64 L129.2 61.2 Z"
          fill="var(--brand-highlight)"
        />
        {/* 顶峰微星点 */}
        <circle cx="82" cy="18" r="2.2" fill="var(--brand-highlight)" />
      </svg>
    </span>
  );
}
