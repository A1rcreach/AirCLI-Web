import { forwardRef, useId, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { buttonClassName, type ButtonSize, type ButtonVariant } from "./button-styles";
import { Tooltip } from "./Tooltip";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  loading?: boolean;
  /**
   * 不可用的原因。给了它，按钮仍然可聚焦、可读出原因，但点击无效。
   * 这是“没权限要说清为什么，不静默隐藏”的落点；不要用 disabled 代替。
   */
  unavailableReason?: string;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", icon, loading = false, unavailableReason, className, children, onClick, type = "button", ...rest },
  ref,
) {
  const reasonId = useId();
  const blocked = Boolean(unavailableReason) || loading;
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (blocked) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };
  const button = (
    <button
      ref={ref}
      type={type}
      className={buttonClassName(variant, size, className)}
      aria-disabled={blocked || undefined}
      aria-busy={loading || undefined}
      aria-describedby={unavailableReason ? reasonId : rest["aria-describedby"]}
      onClick={handleClick}
      {...rest}
    >
      {loading ? <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" /> : icon}
      {children}
      {unavailableReason ? (
        <span id={reasonId} className="sr-only">
          {unavailableReason}
        </span>
      ) : null}
    </button>
  );
  return unavailableReason ? <Tooltip content={unavailableReason}>{button}</Tooltip> : button;
});
