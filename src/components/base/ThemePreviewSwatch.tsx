import { clsx } from "clsx";

export type ThemePreviewChoice = "dark" | "light" | "glass" | "system";
export type ThemePreviewVariant = "card" | "dot";

export interface ThemePreviewSwatchProps {
  /** 要预览的主题：实体主题直接挂载真实 data-theme 消费语义令牌；system 由 dark/light 双半片组合 */
  readonly theme: ThemePreviewChoice;
  /** card：外观弹层与设置页迷你预览卡；dot：主题工作台三态分段胶囊色点 */
  readonly variant?: ThemePreviewVariant;
  readonly className?: string;
}

function SingleThemeCardSurface({
  theme,
  className,
}: {
  readonly theme: Exclude<ThemePreviewChoice, "system">;
  readonly className?: string;
}) {
  return (
    <div
      data-theme={theme}
      data-theme-preview={theme}
      aria-hidden
      className={clsx("ac-theme-swatch w-full p-1.5", className)}
    >
      <div className="ac-swatch-card relative flex h-full flex-col justify-between rounded-[4px] p-1.5">
        <div className="flex items-center gap-1">
          <span className="ac-swatch-accent h-1 w-6 rounded-full" />
          <span className="ac-swatch-line h-1 w-3 rounded-full opacity-60" />
        </div>
        <div className="flex items-end justify-between gap-1">
          <div className="space-y-1">
            <span className="ac-swatch-line block h-1 w-9 rounded-full" />
            <span className="ac-swatch-line block h-1 w-6 rounded-full opacity-60" />
          </div>
          <span className="ac-swatch-star size-1.5 shrink-0 rounded-full" />
        </div>
      </div>
    </div>
  );
}

/**
 * L2 主题预览色板单一真相源原语（零硬编码色值）：
 * - 通过在预览子树挂载真实 data-theme，自动复用该主题的全部语义令牌（底色、光场、卡片、品牌渐变与描边）；
 * - 任何主题令牌调整后，外观弹层、设置页主题选择与 ThemeLab 色点自动 100% 同步，零手工维护成本。
 */
export function ThemePreviewSwatch({
  theme,
  variant = "card",
  className,
}: ThemePreviewSwatchProps) {
  if (variant === "dot") {
    if (theme === "system") {
      return (
        <span
          aria-hidden
          data-theme-preview="system"
          className={clsx(
            "ac-theme-swatch-dot relative inline-block size-2.5 shrink-0 overflow-hidden rounded-full border border-line-subtle",
            className,
          )}
        >
          <span data-theme="dark" className="ac-theme-swatch-dot-half ac-theme-swatch-half-left" />
          <span data-theme="light" className="ac-theme-swatch-dot-half ac-theme-swatch-half-right" />
        </span>
      );
    }
    return (
      <span
        aria-hidden
        data-theme={theme}
        data-theme-preview={theme}
        className={clsx(
          "ac-theme-swatch-dot relative inline-block size-2.5 shrink-0 overflow-hidden rounded-full border",
          className,
        )}
      />
    );
  }

  if (theme === "system") {
    return (
      <div
        aria-hidden
        data-theme-preview="system"
        className={clsx("ac-theme-swatch ac-theme-swatch-split w-full", className)}
      >
        <SingleThemeCardSurface
          theme="dark"
          className="ac-theme-swatch-half ac-theme-swatch-half-left h-full border-0"
        />
        <SingleThemeCardSurface
          theme="light"
          className="ac-theme-swatch-half ac-theme-swatch-half-right h-full border-0"
        />
        <span aria-hidden className="ac-theme-swatch-split-seam" />
      </div>
    );
  }

  return <SingleThemeCardSurface theme={theme} className={className} />;
}
