import { clsx } from "clsx";

export interface SparkSpinnerProps {
  /** 像素尺寸，推荐 12–18 */
  size?: number;
  /** 减少动效覆盖（默认跟随系统 prefers-reduced-motion） */
  reduced?: boolean;
  className?: string;
  label?: string;
}

/**
 * L3 品牌微加载（SparkSpinner）：
 * 按钮、行内操作与表格单元格专用的 12–16px 四角星脉冲旋转器。
 */
export function SparkSpinner({ size = 14, reduced = false, className, label }: SparkSpinnerProps) {
  return (
    <span
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-brand-loader="spark"
      data-state={reduced ? "reduced" : "active"}
      className={clsx("inline-flex shrink-0 items-center justify-center leading-none", className)}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="ac-brand-spark"
        aria-hidden="true"
      >
        <path
          d="M8 1 L9.7 6.3 L15 8 L9.7 9.7 L8 15 L6.3 9.7 L1 8 L6.3 6.3 Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}
