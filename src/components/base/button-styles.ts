import { clsx } from "clsx";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-sm font-medium tracking-tight " +
  "transition-[background-color,border-color,color,box-shadow,transform] duration-fast ease-out " +
  "active:scale-[0.98] aria-disabled:active:scale-100 disabled:active:scale-100 " +
  "disabled:cursor-not-allowed aria-disabled:cursor-not-allowed";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-fg-on-accent shadow-highlight hover:bg-accent-hover hover:shadow-[0_0_0_1px_var(--color-accent-glow),0_6px_20px_-6px_var(--color-accent-glow)]",
  secondary: "border border-line bg-raised text-fg shadow-highlight hover:border-line-strong hover:bg-overlay",
  ghost: "text-fg-secondary hover:bg-hover hover:text-fg",
  danger: "bg-state-danger-solid text-fg-on-danger hover:brightness-110 hover:shadow-[0_6px_20px_-8px_var(--color-danger)]",
};

const unavailable = "aria-disabled:bg-pressed aria-disabled:text-fg-disabled aria-disabled:shadow-none aria-disabled:border-line-subtle aria-disabled:hover:brightness-100";

const sizes: Record<ButtonSize, string> = {
  sm: "h-7 px-2.5 text-xs",
  md: "h-8 px-3 text-sm",
  lg: "h-10 px-4 text-md",
};

export function buttonClassName(variant: ButtonVariant, size: ButtonSize, extra?: string): string {
  return clsx(base, variants[variant], unavailable, sizes[size], extra);
}
