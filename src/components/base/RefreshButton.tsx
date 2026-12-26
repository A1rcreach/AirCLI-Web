import { RefreshCw } from "lucide-react";
import { clsx } from "clsx";
import { Button } from "./Button";
import type { ButtonSize, ButtonVariant } from "./button-styles";
import { Tooltip } from "./Tooltip";
import { useUILocale } from "./ui-locale-context";

export interface RefreshButtonProps {
  readonly onClick: () => void;
  readonly loading?: boolean;
  /** 可选可见文字；默认缺省，呈现极简纯图标按钮 + Tooltip */
  readonly label?: string;
  readonly tooltip?: string;
  readonly ariaLabel?: string;
  readonly size?: ButtonSize;
  readonly variant?: ButtonVariant;
  readonly disabled?: boolean;
  readonly unavailableReason?: string;
  readonly className?: string;
}

/**
 * 统一刷新原语：默认纯图标（size-8），loading 时平滑旋转 RefreshCw，悬停 Tooltip 提示动作语义。
 * 仅在显式传入 label 时展示文字，保持页头与工具条克制轻盈。
 */
export function RefreshButton({
  onClick,
  loading = false,
  label,
  tooltip,
  ariaLabel,
  size = "sm",
  variant = "ghost",
  disabled,
  unavailableReason,
  className,
}: RefreshButtonProps) {
  const uiLocale = useUILocale();
  const resolvedTooltip = tooltip ?? label ?? uiLocale.refresh;
  const resolvedAriaLabel = ariaLabel ?? resolvedTooltip;
  const iconOnly = !label;

  const button = (
    <Button
      size={size}
      variant={variant}
      aria-label={resolvedAriaLabel}
      aria-busy={loading || undefined}
      disabled={disabled}
      unavailableReason={unavailableReason}
      onClick={onClick}
      icon={
        <RefreshCw
          aria-hidden
          className={clsx("size-3.5 shrink-0", loading && "animate-spin")}
        />
      }
      className={clsx(iconOnly && "size-8 px-0", className)}
    >
      {label}
    </Button>
  );

  if (unavailableReason) {
    return button;
  }

  return (
    <Tooltip content={resolvedTooltip} side="bottom">
      {button}
    </Tooltip>
  );
}
