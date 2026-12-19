import { createElement, forwardRef, useId, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { useThemeSkin } from "../../theme/theme-context";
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
  const buttonSkin = useThemeSkin("button");
  const blocked = Boolean(unavailableReason) || loading;
  const defaultClassName = buttonClassName(variant, size, className);
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (blocked) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };
  const content = (
    <>
      <span aria-hidden data-light-layer="" />
      {/* 内容包一层定位元素，保证文字与图标始终浮在光影层之上 */}
      <span className="relative z-1 inline-flex items-center gap-2">
        {loading ? <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" /> : icon}
        {children}
      </span>
      {unavailableReason ? (
        <span id={reasonId} className="sr-only">
          {unavailableReason}
        </span>
      ) : null}
    </>
  );

  const button = buttonSkin
    ? createElement(
        buttonSkin,
        {
          ...rest,
          ref,
          type,
          part: "button",
          variant,
          size,
          loading,
          blocked,
          defaultClassName,
          "data-part": "button",
          "data-sound": variant === "primary" ? "tap" : undefined,
          "data-light": variant,
          "aria-disabled": blocked || undefined,
          "aria-busy": loading || undefined,
          "aria-describedby": unavailableReason ? reasonId : rest["aria-describedby"],
          onClick: handleClick,
        },
        content,
      )
    : (
        <button
          ref={ref}
          type={type}
          className={defaultClassName}
          data-part="button"
          data-sound={variant === "primary" ? "tap" : undefined}
          data-light={variant}
          aria-disabled={blocked || undefined}
          aria-busy={loading || undefined}
          aria-describedby={unavailableReason ? reasonId : rest["aria-describedby"]}
          onClick={handleClick}
          {...rest}
        >
          {content}
        </button>
      );
  return unavailableReason ? <Tooltip content={unavailableReason}>{button}</Tooltip> : button;
});
