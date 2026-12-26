import type { HTMLAttributes, PointerEvent, ReactNode } from "react";
import { clsx } from "clsx";

export interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  /** 极光微光强度，默认 subtle */
  glow?: "subtle" | "accent" | "none";
}

/**
 * 精密工艺表面卡：指针滑过时通过 CSS 自定义属性驱动 1px 边缘与表面极弱航迹青微光，
 * 经 data-surface="panel" / data-part="spotlight-card" 声明式消费 5 通道光学材质令牌，
 * 零 React 重渲染、零主题运行时耦合，全 GPU 合成。
 */
export function SpotlightCard({ children, className, glow = "subtle", onPointerMove, ...rest }: SpotlightCardProps) {
  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    onPointerMove?.(e);
    if (glow === "none") return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      data-surface="panel"
      data-part="spotlight-card"
      data-spotlight={glow}
      data-interactive={glow !== "none" ? "true" : undefined}
      data-light="card"
      className={clsx(
        "group/spot relative overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) bg-(image:--card-sheen) shadow-(--card-shadow) transition-[border-color,box-shadow,transform] duration-fast",
        glow !== "none" && "hover:border-(--card-border-hover) hover:shadow-(--card-shadow-hover)",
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
                ? "radial-gradient(300px circle at var(--spot-x, 50%) var(--spot-y, 50%), var(--spotlight-accent), transparent 72%)"
                : "radial-gradient(260px circle at var(--spot-x, 50%) var(--spot-y, 50%), var(--spotlight-subtle), transparent 72%)",
          }}
        />
      ) : null}
      <span aria-hidden data-light-layer="" />
      <div className="relative z-1">{children}</div>
    </div>
  );
}
