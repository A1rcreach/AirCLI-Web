import { ArrowUpRight, ChevronRight } from "lucide-react";
import { clsx } from "clsx";

export type NavigationCueKind = "drill" | "external";

export interface NavigationCueProps {
  /** drill：应用内详情下钻/卡片穿透（ChevronRight）；external：站外链接/新标签页（ArrowUpRight） */
  readonly kind: NavigationCueKind;
  readonly strokeWidth?: number;
  readonly className?: string;
}

/**
 * 统一跳转图标语义原语：
 * - 应用内下钻一律使用 ChevronRight，配合 group-hover 微右移反馈；
 * - 站外跳转一律使用 ArrowUpRight，配合 group-hover 右上微位移反馈。
 */
export function NavigationCue({ kind, strokeWidth = 1.75, className }: NavigationCueProps) {
  if (kind === "external") {
    return (
      <ArrowUpRight
        aria-hidden
        strokeWidth={strokeWidth}
        className={clsx(
          "size-3.5 shrink-0 transition-transform duration-fast group-hover:translate-x-0.5 group-hover:-translate-y-0.5",
          className,
        )}
      />
    );
  }

  return (
    <ChevronRight
      aria-hidden
      strokeWidth={strokeWidth}
      className={clsx(
        "size-3.5 shrink-0 transition-transform duration-fast group-hover:translate-x-0.5",
        className,
      )}
    />
  );
}
