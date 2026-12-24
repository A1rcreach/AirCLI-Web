import { clsx } from "clsx";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

/** 同时为原生 disabled 与 aria-disabled（如权限受限但保留聚焦与原因说明的按钮）生成对称样式。 */
function forUnavailable(tokens: readonly string[]): string {
  return tokens.flatMap((token) => [`disabled:${token}`, `aria-disabled:${token}`]).join(" ");
}

const base =
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium tracking-tight " +
  "transition-[background-color,border-color,color,box-shadow,transform] duration-fast ease-out " +
  "active:scale-[0.97] " +
  forUnavailable(["active:scale-100", "cursor-not-allowed"]);

// 实底 / 描边变体禁用态：清掉渐变与彩色投影，换成按主题标定的禁用底色、墨色与弱内描边，并屏蔽 hover 态漂移（不用整体 opacity，避免文字发糊）
const unavailableSolid = forUnavailable([
  "bg-(--button-disabled-bg)",
  "bg-none",
  "text-(--button-disabled-fg)",
  "border-transparent",
  "shadow-[inset_0_0_0_1px_var(--button-disabled-border)]",
  "hover:bg-(--button-disabled-bg)",
  "hover:border-transparent",
  "hover:brightness-100",
  "hover:shadow-[inset_0_0_0_1px_var(--button-disabled-border)]",
]);

// ghost 变体禁用态：保持透明底，仅降墨色并屏蔽 hover 染底
const unavailableGhost = forUnavailable([
  "bg-transparent",
  "text-(--button-disabled-fg)",
  "hover:bg-transparent",
  "hover:text-(--button-disabled-fg)",
]);

interface VariantStyle {
  readonly surface: string;
  readonly unavailable: string;
}

const variants: Record<ButtonVariant, VariantStyle> = {
  primary: {
    surface:
      "bg-accent bg-(image:--button-primary-sheen) text-fg-on-accent shadow-(--button-primary-shadow) hover:bg-accent-hover hover:shadow-[0_0_0_1px_var(--color-accent-glow),0_6px_20px_-6px_var(--color-accent-glow)]",
    unavailable: unavailableSolid,
  },
  secondary: {
    surface:
      "border border-line bg-(--button-secondary-bg) text-fg shadow-(--button-secondary-shadow) hover:border-line-strong hover:bg-(--button-secondary-bg-hover)",
    unavailable: unavailableSolid,
  },
  ghost: {
    surface: "text-fg-secondary hover:bg-hover hover:text-fg",
    unavailable: unavailableGhost,
  },
  danger: {
    surface:
      "bg-state-danger-solid bg-(image:--button-primary-sheen) text-fg-on-danger hover:brightness-110 hover:shadow-[0_6px_20px_-8px_var(--color-danger)]",
    unavailable: unavailableSolid,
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
