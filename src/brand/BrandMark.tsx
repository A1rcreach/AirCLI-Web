import { useEffect, useId, useRef } from "react";
import { useTheme } from "../theme/theme-context";
import { useSettingValue } from "../settings";
import { renderIcon, renderWordmark, type BrandTheme } from "./engine";

/** 一个循环的时长：光在棱面上流动一圈、光点沿光束走一遍。 */
const LOOP_MS = 6000;
/** 小尺寸标志不需要高帧率：每秒 20 帧足够平滑，又不占主线程。 */
const FRAME_MS = 50;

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
 * AirCreach 标志（方向三 Prism A，已定稿）：常驻细微动效——棱面上的光持续流动，较大尺寸有沿光束移动的光点。
 * 减少动效（ui.motion = reduce 或系统偏好）时渲染静态版。16px 档用 small、64px 以下用 compact，与导出的 svg 档位一致。
 */
export function BrandMark({ variant = "icon", size, className, label }: BrandMarkProps) {
  const host = useRef<HTMLSpanElement>(null);
  const uid = "b" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const { theme } = useTheme();
  const motion = String(useSettingValue("ui.motion", "system"));
  const brandTheme: BrandTheme = theme === "light" ? "light" : "dark";

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const draw = (t: number | undefined) => {
      const ph = t ?? 0;
      el.innerHTML =
        variant === "icon"
          ? renderIcon(brandTheme, { uid, size, ph, pulse: size >= 96 && t !== undefined ? t : undefined, small: size <= 24, compact: size > 24 && size <= 64 })
          : renderWordmark(brandTheme, { uid, w: Math.round((size * 1200) / 360), h: size, ph, pulse: t });
    };
    if (prefersReducedMotion(motion) || typeof requestAnimationFrame === "undefined") {
      draw(undefined);
      return;
    }
    draw(0);
    let raf = 0;
    let last = performance.now();
    const start = performance.now();
    const tick = (now: number) => {
      if (now - last >= FRAME_MS) {
        last = now;
        draw(((now - start) % LOOP_MS) / LOOP_MS);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [variant, size, brandTheme, motion, uid]);

  return <span ref={host} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} data-brand-mark={variant} className={className} style={{ display: "inline-flex", lineHeight: 0 }} />;
}
