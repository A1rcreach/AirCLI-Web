import { useId } from "react";
import { clsx } from "clsx";
import { BrandWordmark } from "./BrandWordmark";

export interface BrandMarkProps {
  /** icon = 官方 FLAT/VECTOR 雕塑感实心丝带几何 A + 中心下方四角星；wordmark = 几何宽字距字标 */
  variant?: "icon" | "wordmark";
  /** 图标边长或字标高度（像素） */
  size: number;
  /** 单色模式（读 currentColor，用于徽章、水印、低噪场景） */
  mono?: boolean;
  className?: string;
  /** 给读屏的名字；装饰用途时不传 */
  label?: string;
}

// 精确提取自官方 AirCreach FLAT / VECTOR MARK（viewBox="0 0 64 64"）
const BRAND_A_PATH =
  "M32.5 13.2 L55.2 46.4 C56.8 48.7 58.3 49.9 60.0 50.8 C55.4 50.9 52.0 49.7 49.3 46.2 L31.6 19.8 L22.3 32.5 C21.7 33.4 22.0 34.4 23.0 35.4 L25.4 37.6 C20.4 38.7 17.5 40.5 14.5 44.8 C11.9 48.7 9.1 50.8 4.0 50.8 C6.3 49.6 8.1 48.1 9.8 45.8 Z";

const BRAND_STAR_PATH =
  "M30.2 38.8 Q31.0 43.9 35.3 44.65 Q31.0 45.4 30.2 50.5 Q29.4 45.4 25.1 44.65 Q29.4 43.9 30.2 38.8 Z";

/**
 * AirCreach 官方 FLAT / VECTOR MARK（BrandMark）：
 * - 1:1 像素级还原官方实心丝带几何 A 与下方中央负空间锐利四角星（✦），零外部椭圆环；
 * - 具备电影级生命力：A 字本体表面周期滑过细腻克制的光学高光扫光（GPU 合成），四角星与全站节拍器同频微呼吸；
 * - 全部渐变与高光读取 --brand-* CSS 变量（mono 读 currentColor），零硬编码色值，严格遵循减弱动效降级。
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
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="overflow-visible"
      >
        {mono ? null : (
          <defs>
            <linearGradient id={`${uid}-rib`} x1="6" y1="52" x2="58" y2="12" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="var(--brand-ribbon-start)" />
              <stop offset="52%" stopColor="var(--brand-ribbon-mid)" />
              <stop offset="100%" stopColor="var(--brand-ribbon-end)" />
            </linearGradient>
            <linearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="var(--brand-highlight)" stopOpacity="0" />
              <stop offset="50%" stopColor="var(--brand-highlight)" stopOpacity="0.62" />
              <stop offset="100%" stopColor="var(--brand-highlight)" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`${uid}-clip`}>
              <path d={BRAND_A_PATH} />
            </clipPath>
          </defs>
        )}

        {/* 官方实心丝带几何 A 本体 */}
        <path
          d={BRAND_A_PATH}
          fill={mono ? "currentColor" : `url(#${uid}-rib)`}
        />

        {/* 周期滑过的克制光学高光扫光（纯 GPU 合成 transform/opacity，clipPath 严格限定在 A 字内部） */}
        {mono ? null : (
          <g clipPath={`url(#${uid}-clip)`}>
            <rect
              x="-24"
              y="6"
              width="22"
              height="52"
              transform="skewX(-22)"
              fill={`url(#${uid}-sheen)`}
              className="ac-brand-mark-sheen"
            />
          </g>
        )}

        {/* 下方中央负空间锐利四角星（✦）：同频微呼吸 + 悬停微旋亮起 */}
        <path
          d={BRAND_STAR_PATH}
          fill={mono ? "currentColor" : "var(--brand-highlight)"}
          className={clsx(
            "transition-transform duration-normal ease-out group-hover/brand:rotate-45 group-hover/brand:scale-110",
            !mono && "ac-brand-mark-star",
          )}
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
        />
      </svg>
    </span>
  );
}
