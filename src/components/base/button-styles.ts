import { clsx } from "clsx";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium tracking-tight " +
  "transition-[background-color,border-color,color,box-shadow,transform] duration-fast ease-out " +
  "active:scale-[0.97] aria-disabled:active:scale-100 disabled:active:scale-100 " +
  "disabled:cursor-not-allowed aria-disabled:cursor-not-allowed";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-accent bg-(image:--button-primary-sheen) text-fg-on-accent shadow-(--button-primary-shadow) hover:bg-accent-hover hover:shadow-[0_0_0_1px_var(--color-accent-glow),0_6px_20px_-6px_var(--color-accent-glow)]",
  secondary: "border border-line bg-(--button-secondary-bg) text-fg shadow-(--button-secondary-shadow) hover:border-line-strong hover:bg-(--button-secondary-bg-hover)",
  ghost: "text-fg-secondary hover:bg-hover hover:text-fg",
  danger: "bg-state-danger-solid bg-(image:--button-primary-sheen) text-fg-on-danger hover:brightness-110 hover:shadow-[0_6px_20px_-8px_var(--color-danger)]",
};

// 禁用 / 不可用：清掉主按钮渐变与彩色投影，换成按主题标定的禁用态底色、墨色与弱描边（不用整体 opacity，避免文字发糊）
const unavailable =
  "disabled:bg-(--button-disabled-bg) disabled:bg-none disabled:text-(--button-disabled-fg) disabled:shadow-[inset_0_0_0_1px_var(--button-disabled-border)] " +
  "aria-disabled:bg-(--button-disabled-bg) aria-disabled:bg-none aria-disabled:text-(--button-disabled-fg) aria-disabled:shadow-[inset_0_0_0_1px_var(--button-disabled-border)] aria-disabled:hover:brightness-100";

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 px-2.5 text-xs narrow:h-7",
  md: "h-9 px-3.5 text-sm narrow:h-8 narrow:px-3",
  lg: "h-11 px-5 text-md narrow:h-10",
};

export function buttonClassName(variant: ButtonVariant, size: ButtonSize, extra?: string): string {
  return clsx(base, variants[variant], unavailable, sizes[size], extra);
}
