import { lazy, Suspense, useMemo } from "react";
import type { Format as NumberFlowFormat } from "@number-flow/react";
import { clsx } from "clsx";
import { useMotionReduced } from "../../primitive/reduced-motion";

const LazyNumberFlow = lazy(() => import("@number-flow/react"));

function supportsNumberFlowRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof customElements !== "undefined" &&
    typeof Element !== "undefined" &&
    typeof Element.prototype.animate === "function"
  );
}

export interface MetricFlowProps {
  /** 数值；undefined 或非有限值时显示 fallback 占位 */
  readonly value: number | undefined;
  /** 固定小数位数（未提供 format 时生效） */
  readonly decimals?: number;
  /** 自定义 Intl.NumberFormatOptions */
  readonly format?: NumberFlowFormat;
  /** 前缀（如 # 或 $） */
  readonly prefix?: string;
  /** 后缀（如 % 或 ms） */
  readonly suffix?: string;
  /** 离线或无数据占位（默认 "—"） */
  readonly fallback?: string;
  readonly className?: string;
}

function formatStaticValue(
  value: number,
  decimals: number | undefined,
  format: NumberFlowFormat | undefined,
  prefix: string | undefined,
  suffix: string | undefined,
): string {
  const formatted = format
    ? new Intl.NumberFormat(undefined, format).format(value)
    : decimals !== undefined
      ? value.toFixed(decimals)
      : String(value);
  return `${prefix ?? ""}${formatted}${suffix ?? ""}`;
}

/**
 * 精密天文仪表数字滚转组件（MetricFlow）：
 * - 唯一收敛 @number-flow/react 的自有抽象层，业务组件严禁直接 import 第三方数字动效库；
 * - 搭配可变字体 tabular-nums，实现实时遥测数值的顺滑滚转与零宽度抖动；
 * - 首屏 / 减弱动态（data-motion="reduce"）/ 无 Web Animations 环境自动无缝退化为静态等宽读数，零闪烁。
 */
export function MetricFlow({
  value,
  decimals,
  format,
  prefix,
  suffix,
  fallback = "—",
  className,
}: MetricFlowProps) {
  const reduced = useMotionReduced();

  const resolvedFormat = useMemo<NumberFlowFormat | undefined>(() => {
    if (format) return format;
    if (decimals !== undefined) {
      return {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        useGrouping: false,
      };
    }
    return { useGrouping: false };
  }, [format, decimals]);

  if (value === undefined || !Number.isFinite(value)) {
    return (
      <span data-metric-flow="empty" className={clsx("ac-metric-flow tabular-nums", className)}>
        {fallback}
      </span>
    );
  }

  const staticText = formatStaticValue(value, decimals, format, prefix, suffix);
  const staticNode = (
    <span data-metric-flow="static" className={clsx("ac-metric-flow tabular-nums", className)}>
      {staticText}
    </span>
  );

  if (reduced || !supportsNumberFlowRuntime()) {
    return staticNode;
  }

  return (
    <Suspense fallback={staticNode}>
      <LazyNumberFlow
        data-metric-flow="live"
        value={value}
        format={resolvedFormat}
        prefix={prefix}
        suffix={suffix}
        respectMotionPreference
        className={clsx("ac-metric-flow tabular-nums", className)}
      />
    </Suspense>
  );
}
