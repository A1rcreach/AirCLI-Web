import { Tooltip as T } from "radix-ui";
import type { ReactNode } from "react";

export const TooltipProvider = T.Provider;

interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
}

/** 提示：只放补充信息；不可用原因这类关键信息同时写进 aria-describedby，不只靠悬停。 */
export function Tooltip({ content, children, side = "top" }: TooltipProps) {
  return (
    <T.Root delayDuration={300}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          data-surface="overlay"
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className="z-(--z-tooltip) max-w-72 rounded-md border border-line bg-overlay px-2.5 py-1.5 text-xs text-fg shadow-overlay animate-pop-in"
        >
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
