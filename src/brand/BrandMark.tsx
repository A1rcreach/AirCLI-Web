import { useId, useMemo } from "react";
import { useTheme } from "../theme/theme-context";
import { useSettingValue } from "../settings";
import { renderIcon, renderWordmark, type BrandTheme } from "./engine";

function prefersReducedMotion(setting: string): boolean {
  if (setting === "reduce") return true;
  return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

interface BrandMarkProps {
  variant?: "icon" | "wordmark";
  /** 图标边长或字标高度（像素） */
  size: number;
  className?: string;
  /** 给读屏的名字；装饰用途时不给 */
  label?: string;
}

/**
 * AirCreach 标志（Prism A）：
 * 采用单次 SVG 渲染 + GPU 合成呼吸微光，彻底避免高频 innerHTML 重绘对主线程的占用。
 */
export function BrandMark({ variant = "icon", size, className, label }: BrandMarkProps) {
  const uid = "b" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const { theme } = useTheme();
  const motion = String(useSettingValue("ui.motion", "system"));
  const brandTheme: BrandTheme = theme === "light" ? "light" : "dark";
  const reduced = prefersReducedMotion(motion);

  const svgHtml = useMemo(() => {
    const ph = 0.28;
    return variant === "icon"
      ? renderIcon(brandTheme, {
          uid,
          size,
          ph,
          small: size <= 24,
          compact: size > 24 && size <= 64,
        })
      : renderWordmark(brandTheme, {
          uid,
          w: Math.round((size * 1200) / 360),
          h: size,
          ph,
        });
  }, [variant, size, brandTheme, uid]);

  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-brand-mark={variant}
      className={
        className
          ? `${className}${!reduced && variant === "icon" ? " drop-shadow-[0_0_8px_var(--color-accent-glow)]" : ""}`
          : !reduced && variant === "icon"
            ? "drop-shadow-[0_0_8px_var(--color-accent-glow)]"
            : undefined
      }
      style={{ display: "inline-flex", lineHeight: 0 }}
      dangerouslySetInnerHTML={{ __html: svgHtml }}
    />
  );
}
