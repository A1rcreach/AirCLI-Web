import { useId } from "react";
import { clsx } from "clsx";

export interface BrandOrbitMarkProps {
  /** 徽标高度（像素），宽度按 200:136 比例自动计算；推荐 48–120，用于登录舞台、空状态等品牌门面 */
  size?: number;
  className?: string;
  label?: string;
}

// 细长锐利四角星（中心大星 / 内芯 / 轨道左缘小星共用同一几何）
const SLENDER_STAR =
  "M 0 -54 C 1.6 -9.5, 6 -1.6, 30 0 C 6 1.6, 1.6 9.5, 0 54 C -1.6 9.5, -6 1.6, -30 0 C -6 -1.6, -1.6 -9.5, 0 -54 Z";
const SLENDER_STAR_CORE =
  "M 0 -34 C 0.9 -5, 3.5 -0.9, 17 0 C 3.5 0.9, 0.9 5, 0 34 C -0.9 5, -3.5 0.9, -17 0 C -3.5 -0.9, -0.9 -5, 0 -34 Z";

/**
 * AirCreach 倾斜星轨四角星徽标（BrandOrbitMark）：
 * -32° 倾斜星轨椭圆 + 对侧镜面高光弧 + 中心细长四角星 + 轨道左缘微星。
 * 100% 消费 --brand-* CSS 语义变量，切主题瞬间换色；零硬编码色值。
 */
export function BrandOrbitMark({ size = 72, className, label }: BrandOrbitMarkProps) {
  const uid = "bo" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const width = Math.round((size * 200) / 136);

  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-brand-mark="orbit"
      className={clsx("inline-flex shrink-0 items-center justify-center leading-none", className)}
    >
      <svg
        width={width}
        height={size}
        viewBox="-100 -68 200 136"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="overflow-visible"
        style={{ filter: "drop-shadow(0 0 14px var(--brand-star-glow))" }}
      >
        <defs>
          <linearGradient id={`${uid}-ring`} gradientUnits="userSpaceOnUse" x1="-76" y1="30" x2="76" y2="-30">
            <stop offset="0%" stopColor="var(--brand-ribbon-start)" stopOpacity="0.3" />
            <stop offset="44%" stopColor="var(--brand-ribbon-end)" stopOpacity="0.86" />
            <stop offset="86%" stopColor="var(--brand-highlight)" stopOpacity="1" />
            <stop offset="100%" stopColor="var(--brand-ribbon-mid)" stopOpacity="0.65" />
          </linearGradient>
          <linearGradient id={`${uid}-star`} gradientUnits="userSpaceOnUse" x1="-30" y1="-54" x2="30" y2="54">
            <stop offset="0%" stopColor="var(--brand-highlight)" />
            <stop offset="50%" stopColor="var(--brand-ribbon-mid)" />
            <stop offset="100%" stopColor="var(--brand-ribbon-start)" />
          </linearGradient>
          <radialGradient id={`${uid}-flare`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--brand-highlight)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="var(--brand-highlight)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* 倾斜星轨 */}
        <ellipse rx="74" ry="27" transform="rotate(-32)" stroke={`url(#${uid}-ring)`} strokeWidth="1.65" />
        {/* 对侧镜面高光弧 */}
        <ellipse
          rx="74"
          ry="27"
          transform="rotate(-32)"
          stroke="var(--brand-highlight)"
          strokeWidth="1.15"
          opacity="0.7"
          strokeDasharray="78 168"
        />
        <ellipse
          rx="74"
          ry="27"
          transform="rotate(-32)"
          stroke="var(--brand-ribbon-end)"
          strokeWidth="1"
          opacity="0.6"
          strokeDasharray="54 192"
          strokeDashoffset="-128"
        />

        {/* 中心细长四角星 */}
        <circle r="24" fill={`url(#${uid}-flare)`} opacity="0.76" />
        <path d={SLENDER_STAR} fill={`url(#${uid}-star)`} />
        <path d={SLENDER_STAR_CORE} fill="var(--brand-highlight)" fillOpacity="0.85" />

        {/* 轨道左缘微星 */}
        <g transform="translate(-59, 6) scale(0.176)">
          <circle r="40" fill={`url(#${uid}-flare)`} />
          <path d={SLENDER_STAR} fill="var(--brand-highlight)" />
        </g>
      </svg>
    </span>
  );
}
