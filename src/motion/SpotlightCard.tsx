import { useRef, type HTMLAttributes, type PointerEvent, type ReactNode } from "react";
import { clsx } from "clsx";

interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  /** 极光微光强度，默认 subtle */
  glow?: "subtle" | "accent" | "none";
}

/**
 * 精密工艺表面卡：指针滑过时通过 CSS 自定义属性驱动 1px 边缘与表面极弱航迹青微光，
 * 零 React 重渲染，全 GPU 合成。
 */
export function SpotlightCard({ children, className, glow = "subtle", onPointerMove, ...rest }: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(e);
    if (glow === "none") return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      data-spotlight={glow}
      className={clsx(
        "group/spot relative overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) shadow-(--card-shadow) transition-[border-color,box-shadow] duration-fast",
        glow !== "none" && "hover:border-line-strong",
        className,
      )}
      {...rest}
    >
      {glow !== "none" ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-normal group-hover/spot:opacity-100"
          style={{
            background:
              glow === "accent"
                ? "radial-gradient(280px circle at var(--spot-x, 50%) var(--spot-y, 50%), color-mix(in srgb, var(--color-accent-solid) 14%, transparent), transparent 70%)"
                : "radial-gradient(240px circle at var(--spot-x, 50%) var(--spot-y, 50%), color-mix(in srgb, var(--color-text-primary) 6%, transparent), transparent 70%)",
          }}
        />
      ) : null}
      <div className="relative z-1">{children}</div>
    </div>
  );
}
