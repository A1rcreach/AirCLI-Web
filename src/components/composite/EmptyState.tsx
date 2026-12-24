import type { ReactNode } from "react";
import { clsx } from "clsx";

interface EmptyStateProps {
  title: ReactNode;
  description?: ReactNode;
  /** 图标（lucide 组件实例）：放在带品牌微光的方块里 */
  icon?: ReactNode;
  /** 下一步：按钮或链接 */
  actions?: ReactNode;
  /** sm：嵌在卡片或步骤里的小号空状态 */
  size?: "md" | "sm";
  /** 作为区域时的可访问名称 */
  label?: string;
  className?: string;
}

/** 空状态：居中的图标方块、一句标题、一句说明和下一步入口，背景是淡淡的等高线；列表为空时统一用它，不用虚线框。 */
export function EmptyState({ title, description, icon, actions, size = "md", label, className }: EmptyStateProps) {
  const sm = size === "sm";
  return (
    <section
      aria-label={label}
      className={clsx(
        "relative isolate flex flex-col items-center overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) text-center shadow-(--card-shadow) animate-rise-in",
        sm ? "px-5 py-8" : "px-6 py-12",
        className,
      )}
    >
      <div aria-hidden className="material-contour pointer-events-none absolute inset-0 -z-10 opacity-60 [mask-image:radial-gradient(60%_80%_at_50%_0%,black,transparent)]" />
      {icon ? (
        <span aria-hidden className={clsx("grid place-items-center rounded-xl", sm ? "mb-3 size-10" : "mb-4 size-12", " border border-accent/25 bg-accent-soft text-accent-fg shadow-[0_0_28px_-8px_var(--color-accent-glow)]")}>
          {icon}
        </span>
      ) : null}
      <p className={clsx("text-fg", sm ? "text-sm font-medium" : "type-section")}>{title}</p>
      {description ? <p className="mt-1.5 max-w-md text-sm text-fg-secondary">{description}</p> : null}
      {actions ? <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{actions}</div> : null}
    </section>
  );
}
