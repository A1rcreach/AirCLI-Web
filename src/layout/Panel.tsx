import type { ReactNode } from "react";
import { clsx } from "clsx";
import { ScrollRegion } from "./ScrollRegion";

interface PanelProps {
  title: ReactNode;
  /** 区域的无障碍名称（标题不是纯文本时必填） */
  label?: string;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** 面板（可滚动内容段即是带名称的 region，外层不再重复声明地标）：外框固定，头部和底部固定，只有内容段滚动。用于详情面板、分栏列表等。 */
export function Panel({ title, label, actions, footer, children, className }: PanelProps) {
  return (
    <div className={clsx("flex min-h-0 flex-col bg-(--panel-bg) [--scroll-fade:var(--panel-bg)]", className)}>
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-(--panel-divider) px-4">
        <h2 className="type-label truncate text-fg">{title}</h2>
        {actions ? <div className="flex items-center gap-1">{actions}</div> : null}
      </header>
      <ScrollRegion label={label ?? (typeof title === "string" ? title : undefined)}>{children}</ScrollRegion>
      {footer ? <footer className="shrink-0 border-t border-(--panel-divider) px-4 py-2.5">{footer}</footer> : null}
    </div>
  );
}
