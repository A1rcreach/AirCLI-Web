import { useEffect, useId, useState } from "react";
import { clsx } from "clsx";
import { BrandWordmark } from "./BrandWordmark";
import type { BrandLoadingContext } from "../primitive/loading";

export interface BrandLoaderProps {
  /** 场景标识：严格限定于应用启动、鉴权门控与未知目标整页路由切换 */
  context?: BrandLoadingContext;
  /** 尺寸档位：stage（全屏/门控舞台）或 compact（居中过渡） */
  size?: "stage" | "compact";
  /** 可访问性状态文案与视觉副标题 */
  label?: string;
  /** 延迟显现毫秒数（默认 0；快速响应门控如契约核对可传 400、路由挂起可传 150 防闪现） */
  delayMs?: number;
  /** 是否显示 AIRCREACH 字标（stage 默认 true，compact 默认 false） */
  showWordmark?: boolean;
  /** 显式减弱动效覆盖（默认同时尊重系统 prefers-reduced-motion 与 [data-motion="reduce"]） */
  reduced?: boolean;
  className?: string;
}

/**
 * AirCreach 电影感品牌加载器（BrandLoader）：
 * 纯 SVG 极光星芒几何 + 轨道描线 + 四角星呼吸光晕，全部颜色由 --brand-* 主题令牌驱动。
 * 严格限定用于应用初次启动（boot）、登录/鉴权门控（auth-gate）与未知目标整页路由切换（route-unknown）；
 * 严禁放进几何可预测的卡片、列表或表格内部。
 */
export function BrandLoader({
  context = "boot",
  size = "stage",
  label,
  delayMs = 0,
  showWordmark,
  reduced = false,
  className,
}: BrandLoaderProps) {
  const uid = "bl" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [revealedDelay, setRevealedDelay] = useState<number | null>(null);
  const visible = delayMs <= 0 || revealedDelay === delayMs;

  useEffect(() => {
    if (delayMs <= 0) return;
    const id = setTimeout(() => setRevealedDelay(delayMs), delayMs);
    return () => clearTimeout(id);
  }, [delayMs]);

  const isStage = size === "stage";
  const renderWordmark = showWordmark ?? isStage;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label ?? "Loading"}
      data-loading-primitive="brand"
      data-loading-context={context}
      data-state={reduced ? "reduced" : "active"}
      className={clsx(
        "relative flex flex-col items-center justify-center",
        isStage ? "min-h-56 w-full gap-4 px-6 py-10" : "min-h-32 gap-3 px-4 py-6",
        className,
      )}
    >
      {visible ? (
        <>
          <svg
            width={isStage ? 180 : 68}
            height={isStage ? 96 : 68}
            viewBox={isStage ? "0 0 240 128" : "0 0 64 64"}
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            style={{ filter: "drop-shadow(0 0 18px var(--brand-star-glow))" }}
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id={`${uid}-aurora`}
                x1={isStage ? "36" : "8"}
                y1={isStage ? "108" : "8"}
                x2={isStage ? "204" : "56"}
                y2={isStage ? "24" : "56"}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="var(--brand-ribbon-start)" />
                <stop offset="50%" stopColor="var(--brand-ribbon-mid)" />
                <stop offset="100%" stopColor="var(--brand-highlight)" />
              </linearGradient>
            </defs>

            {isStage ? (
              <>
                <path
                  d="M54 102 C82 88, 98 24, 120 24 C140 24, 152 88, 182 102"
                  stroke={`url(#${uid}-aurora)`}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  className="ac-brand-loader-ribbon"
                />
                <ellipse
                  cx="120"
                  cy="66"
                  rx="86"
                  ry="28"
                  transform="rotate(-16 120 66)"
                  stroke="var(--brand-orbit-line)"
                  strokeWidth="1.4"
                  strokeDasharray="260"
                  className="ac-brand-loader-orbit"
                />
                <path
                  d="M120 48 L124.4 59.6 L136 64 L124.4 68.4 L120 80 L115.6 68.4 L104 64 L115.6 59.6 Z"
                  fill="var(--brand-highlight)"
                  className="ac-brand-loader-star"
                />
              </>
            ) : (
              <>
                <g className="ac-brand-loader-ring-a">
                  <ellipse
                    cx="32"
                    cy="32"
                    rx="25"
                    ry="12.5"
                    transform="rotate(-24 32 32)"
                    stroke={`url(#${uid}-aurora)`}
                    strokeWidth="1.6"
                    strokeDasharray="108 32"
                    strokeLinecap="round"
                  />
                </g>
                <g className="ac-brand-loader-ring-b">
                  <ellipse
                    cx="32"
                    cy="32"
                    rx="18.5"
                    ry="9.2"
                    transform="rotate(36 32 32)"
                    stroke="var(--brand-orbit-line)"
                    strokeWidth="1.35"
                    strokeDasharray="72 26"
                    strokeLinecap="round"
                  />
                </g>
                <path
                  d="M32 22.5 L34.5 29.5 L41.5 32 L34.5 34.5 L32 41.5 L29.5 34.5 L22.5 32 L29.5 29.5 Z"
                  fill="var(--brand-highlight)"
                  className="ac-brand-loader-core"
                />
              </>
            )}
          </svg>

          {renderWordmark || label ? (
            <div className="flex flex-col items-center gap-1.5 text-center">
              {renderWordmark ? <BrandWordmark size={isStage ? 15 : 13} /> : null}
              {label ? (
                <p className="font-mono text-xs tracking-caps text-fg-tertiary">{label}</p>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
