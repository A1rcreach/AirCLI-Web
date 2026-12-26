import { clsx } from "clsx";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

// 不可用态（原生 disabled 与 aria-disabled，如权限受限但保留聚焦与原因说明的按钮）样式。
// 每个 disabled:* / aria-disabled:* 类名都必须以完整静态字面量写出，Tailwind v4 只做静态扫描，
// 运行时拼接前缀会导致生产 CSS 漏生成对应规则。
const UNAVAILABLE_COMMON = [
  "disabled:active:scale-100",
  "aria-disabled:active:scale-100",
  "disabled:cursor-not-allowed",
  "aria-disabled:cursor-not-allowed",
] as const;

// 实底 / 描边变体禁用态：清掉渐变与彩色投影，换成按主题标定的禁用底色、墨色与弱内描边，并屏蔽 hover 态漂移（不用整体 opacity，避免文字发糊）
const UNAVAILABLE_SOLID = [
  "disabled:bg-(--button-disabled-bg)",
  "aria-disabled:bg-(--button-disabled-bg)",
  "disabled:bg-none",
  "aria-disabled:bg-none",
  "disabled:text-(--button-disabled-fg)",
  "aria-disabled:text-(--button-disabled-fg)",
  "disabled:border-transparent",
  "aria-disabled:border-transparent",
  "disabled:shadow-[inset_0_0_0_1px_var(--button-disabled-border)]",
  "aria-disabled:shadow-[inset_0_0_0_1px_var(--button-disabled-border)]",
  "disabled:hover:bg-(--button-disabled-bg)",
  "aria-disabled:hover:bg-(--button-disabled-bg)",
  "disabled:hover:border-transparent",
  "aria-disabled:hover:border-transparent",
  "disabled:hover:brightness-100",
  "aria-disabled:hover:brightness-100",
  "disabled:hover:shadow-[inset_0_0_0_1px_var(--button-disabled-border)]",
  "aria-disabled:hover:shadow-[inset_0_0_0_1px_var(--button-disabled-border)]",
] as const;

// ghost 变体禁用态：保持透明底，仅降墨色并屏蔽 hover 染底
const UNAVAILABLE_GHOST = [
  "disabled:bg-transparent",
  "aria-disabled:bg-transparent",
  "disabled:text-(--button-disabled-fg)",
  "aria-disabled:text-(--button-disabled-fg)",
  "disabled:hover:bg-transparent",
  "aria-disabled:hover:bg-transparent",
  "disabled:hover:text-(--button-disabled-fg)",
  "aria-disabled:hover:text-(--button-disabled-fg)",
] as const;

const base =
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium tracking-tight " +
  "transition-[background-color,border-color,color,box-shadow,transform] duration-fast ease-out " +
  "active:scale-[0.97] " +
  UNAVAILABLE_COMMON.join(" ");

interface VariantStyle {
  readonly surface: string;
  readonly unavailable: string;
}

const variants: Record<ButtonVariant, VariantStyle> = {
  primary: {
    surface:
      "bg-accent bg-(image:--button-primary-sheen) text-fg-on-accent shadow-(--button-primary-shadow) hover:bg-accent-hover hover:shadow-[0_0_0_1px_var(--color-accent-glow),0_6px_20px_-6px_var(--color-accent-glow)]",
    unavailable: UNAVAILABLE_SOLID.join(" "),
  },
  secondary: {
    surface:
      "border border-line bg-(--button-secondary-bg) text-fg shadow-(--button-secondary-shadow) hover:border-line-strong hover:bg-(--button-secondary-bg-hover)",
    unavailable: UNAVAILABLE_SOLID.join(" "),
  },
  ghost: {
    surface: "text-fg-secondary hover:bg-hover hover:text-fg",
    unavailable: UNAVAILABLE_GHOST.join(" "),
  },
  danger: {
    surface:
      "bg-state-danger-solid bg-(image:--button-primary-sheen) text-fg-on-danger hover:brightness-110 hover:shadow-[0_6px_20px_-8px_var(--color-danger)]",
    unavailable: UNAVAILABLE_SOLID.join(" "),
  },
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 px-2.5 text-xs narrow:h-7",
  md: "h-9 px-3.5 text-sm narrow:h-8 narrow:px-3",
  lg: "h-11 px-5 text-md narrow:h-10",
};

export function buttonClassName(variant: ButtonVariant, size: ButtonSize, extra?: string): string {
  const style = variants[variant];
  return clsx(base, style.surface, style.unavailable, sizes[size], extra);
}
