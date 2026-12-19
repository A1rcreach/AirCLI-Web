import { useId } from "react";
import { clsx } from "clsx";
import { BrandWordmark } from "./BrandWordmark";

export interface BrandMarkProps {
  /** icon = 扁平负空间星芒 A（实心切面 A + 拱下负空间四角星）；wordmark = ΛIRCR≡ΛCH 定制几何字标 */
  variant?: "icon" | "wordmark";
  /** 图标边长或字标高度（像素） */
  size: number;
  /** 单色模式（读 currentColor，用于徽章、水印、低噪场景） */
  mono?: boolean;
  className?: string;
  /** 给读屏的名字；装饰用途时不传 */
  label?: string;
}

// 扁平切面几何 A（viewBox 0 0 130 108）：外轮廓锐利、内拱为负空间
const FACETED_A_PATH = "M 65 10 L 107 91 L 96 93 L 86 88 L 65 39 L 44 88 L 34 93 L 23 91 Z";
// 左侧受光切面
const FACETED_A_SPECULAR = "M 65 10 L 65 39 L 44 88 L 34 93 L 23 91 Z";
// 拱下负空间锐利四角星
const FACETED_A_STAR =
  "M 0 -13 C 1.1 -2.8, 2.8 -1.1, 13 0 C 2.8 1.1, 1.1 2.8, 0 13 C -1.1 2.8, -2.8 1.1, -13 0 C -2.8 -1.1, -1.1 -2.8, 0 -13 Z";

/**
 * AirCreach 扁平负空间星芒 A（BrandMark）：
 * - 实心切面几何 A + 拱下负空间锐利四角星，16px～128px 全尺寸轮廓清晰；
 * - 渐变读取 --brand-ribbon-* / --brand-highlight 令牌（mono 读 currentColor），零硬编码色值；
 * - 四角星与全站节拍器同频微呼吸，严格遵循减弱动效降级。
 */
export function BrandMark({ variant = "icon", size, mono = false, className, label }: BrandMarkProps) {
  const uid = "bm" + useId().replace(/[^a-zA-Z0-9]/g, "");

  if (variant === "wordmark") {
    return <BrandWordmark size={size} className={className} label={label} />;
  }

  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-brand-mark="icon"
      className={clsx("group/brand inline-flex shrink-0 items-center justify-center leading-none", className)}
    >
      <svg
        width={size}
        height={size}
        viewBox="15 4 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="overflow-visible"
      >
        {mono ? null : (
          <defs>
            <linearGradient id={`${uid}-facet`} x1="65" y1="10" x2="96" y2="96" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="var(--brand-highlight)" />
              <stop offset="55%" stopColor="var(--brand-ribbon-mid)" />
              <stop offset="100%" stopColor="var(--brand-ribbon-start)" />
            </linearGradient>
          </defs>
        )}

        <path d={FACETED_A_PATH} fill={mono ? "currentColor" : `url(#${uid}-facet)`} />
        {mono ? null : <path d={FACETED_A_SPECULAR} fill="var(--brand-highlight)" fillOpacity="0.22" />}

        <g transform="translate(65, 76)">
          <path
            d={FACETED_A_STAR}
            fill={mono ? "currentColor" : "var(--brand-highlight)"}
            className={clsx(
              "transition-transform duration-normal ease-out group-hover/brand:rotate-45 group-hover/brand:scale-110",
              !mono && "ac-brand-mark-star",
            )}
            style={{ transformBox: "fill-box", transformOrigin: "center" }}
          />
        </g>
      </svg>
    </span>
  );
}
