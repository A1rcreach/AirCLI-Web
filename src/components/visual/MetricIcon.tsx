import { clsx } from "clsx";
import { METRIC_ICON_REGISTRY, type MetricIconKind } from "./metric-icon-meta";

export type MetricIconSize = "xs" | "sm" | "md";

export interface MetricIconProps {
  readonly kind: MetricIconKind;
  /** 是否包裹柔和语义微光底托 */
  readonly tinted?: boolean;
  readonly size?: MetricIconSize;
  /** 覆盖默认语义色调类 */
  readonly toneClass?: string;
  readonly className?: string;
}

const ICON_SIZE_CLASS: Readonly<Record<MetricIconSize, string>> = {
  xs: "size-3",
  sm: "size-3.5",
  md: "size-4",
};

const TINT_BOX_CLASS: Readonly<Record<MetricIconSize, string>> = {
  xs: "size-5 rounded-md",
  sm: "size-6 rounded-md",
  md: "size-7 rounded-lg",
};

/**
 * 全站统一语义微图标原语：
 * - 统一使用 lucide-react，线宽恒定 1.75，三阶标准尺寸（12px / 14px / 16px）；
 * - tinted 模式下自动以当前语义色混合柔和玻璃微光底托，三套主题零硬编码色值。
 */
export function MetricIcon({
  kind,
  tinted = false,
  size = "sm",
  toneClass,
  className,
}: MetricIconProps) {
  const spec = METRIC_ICON_REGISTRY[kind];
  const Icon = spec.icon;
  const colorClass = toneClass ?? spec.toneClass;

  if (!tinted) {
    return (
      <Icon
        aria-hidden
        strokeWidth={1.75}
        className={clsx("shrink-0", ICON_SIZE_CLASS[size], colorClass, className)}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={clsx(
        "inline-flex shrink-0 items-center justify-center ring-1 ring-inset",
        TINT_BOX_CLASS[size],
        colorClass,
        className,
      )}
      style={{
        backgroundColor: "color-mix(in oklab, currentColor 13%, transparent)",
        borderColor: "color-mix(in oklab, currentColor 22%, transparent)",
        boxShadow: "inset 0 1px 0 color-mix(in oklab, currentColor 18%, transparent)",
      }}
    >
      <Icon strokeWidth={1.75} className={ICON_SIZE_CLASS[size]} />
    </span>
  );
}
