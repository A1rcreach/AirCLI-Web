import type { ReactNode } from "react";
import { clsx } from "clsx";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

const tones: Record<BadgeTone, string> = {
  neutral: "bg-pressed text-fg-secondary",
  accent: "bg-accent-soft text-accent-fg",
  success: "bg-state-success-soft text-state-success",
  warning: "bg-state-warning-soft text-state-warning",
  danger: "bg-state-danger-soft text-state-danger",
  info: "bg-state-info-soft text-state-info",
};

interface BadgeProps {
  tone?: BadgeTone;
  /** 前置圆点；live 时圆点有一圈缓慢扩散，表示实时状态 */
  dot?: boolean;
  live?: boolean;
  mono?: boolean;
  /** 前置自定义指示元素（如 StatusIndicator），优先于 dot */
  leading?: ReactNode;
  children: ReactNode;
}

/** 徽标：状态必须同时有文字，颜色只是辅助（色弱用户也能分辨）。 */
export function Badge({ tone = "neutral", dot, live, mono, leading, children }: BadgeProps) {
  return (
    <span className={clsx("inline-flex h-5 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-xs font-medium ring-1 ring-current/15 ring-inset", tones[tone], mono && "font-mono text-2xs")}>
      {leading ?? (dot ? <span aria-hidden className={clsx("size-1.5 rounded-full bg-current", live && "animate-node-pulse")} /> : null)}
      <span className="block min-w-0 truncate [&>svg]:mr-1 [&>svg]:inline [&>svg]:align-[-2px]">{children}</span>
    </span>
  );
}
