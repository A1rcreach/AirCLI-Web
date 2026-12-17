import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { clsx } from "clsx";

interface DisclosureProps {
  /** 摘要行：始终可见的一句话标题 */
  summary: ReactNode;
  /** 摘要行右侧的弱提示（收起时告诉用户里面有什么） */
  hint?: ReactNode;
  icon?: ReactNode;
  defaultOpen?: boolean;
  /** framed：独立成块的卡片面；不给时是嵌在表单里的轻量展开行（高级选项） */
  framed?: boolean;
  label?: string;
  children: ReactNode;
}

/**
 * 渐进式披露：低频说明、高级与可选字段默认收起，点摘要行才展开。
 * 用原生 details/summary（键盘、读屏器、页内查找都天然可用；收起时内容仍在文档里，不丢状态）。
 */
export function Disclosure({ summary, hint, icon, defaultOpen, framed, label, children }: DisclosureProps) {
  return (
    <details
      open={defaultOpen}
      aria-label={label}
      className={clsx(
        "group/disclosure",
        framed && "overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) shadow-(--card-shadow)",
      )}
    >
      <summary
        className={clsx(
          "flex cursor-pointer list-none items-center gap-2 text-sm outline-none transition-colors duration-fast [&::-webkit-details-marker]:hidden",
          framed ? "px-4 py-3 hover:bg-hover" : "-mx-1 rounded-sm px-1 py-1 text-fg-secondary hover:text-fg",
        )}
      >
        <ChevronRight aria-hidden className="size-4 shrink-0 text-fg-tertiary transition-transform duration-normal ease-spring group-open/disclosure:rotate-90" />
        {icon ? <span className="text-accent-fg">{icon}</span> : null}
        <span className={clsx("font-medium", framed ? "text-fg" : undefined)}>{summary}</span>
        {hint ? <span className="ml-auto truncate pl-3 text-xs text-fg-tertiary group-open/disclosure:hidden">{hint}</span> : null}
      </summary>
      <div className={clsx("animate-disclosure-in", framed ? "border-t border-line-subtle px-4 py-4" : "pt-3")}>{children}</div>
    </details>
  );
}
