import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "../../i18n/i18n-context";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

interface DialogContentProps {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  width?: "sm" | "md" | "lg";
}

const widths = { sm: "w-[min(400px,calc(100vw-32px))]", md: "w-[min(560px,calc(100vw-32px))]", lg: "w-[min(760px,calc(100vw-32px))]" };

/** 对话框：外框固定（最大高度 min(640px, 85dvh)），头和底部按钮固定，只有中间滚动。 */
export function DialogContent({ title, description, children, footer, width = "md" }: DialogContentProps) {
  const { t } = useI18n();
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-(--z-overlay) bg-scrim backdrop-blur-sm animate-overlay-in" />
      <D.Content
        className={`fixed left-1/2 top-1/2 z-(--z-overlay) flex max-h-[min(640px,85dvh)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-(--overlay-border) bg-(--overlay-bg) shadow-(--overlay-shadow) outline-none animate-content-in ${widths[width]}`}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line-subtle bg-(image:--card-head-bg) px-5 py-4">
          <div>
            <D.Title className="type-title text-fg">{title}</D.Title>
            {description ? <D.Description className="mt-1 text-sm text-fg-secondary">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
          </div>
          <D.Close aria-label={t("dialog.close")} className="-mr-1 rounded-sm p-1 text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg">
            <X aria-hidden className="size-4" />
          </D.Close>
        </header>
        {children ? <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 text-sm text-fg-secondary">{children}</div> : null}
        {footer ? <footer className="flex justify-end gap-2 border-t border-line-subtle bg-(--table-head-bg) px-5 py-3">{footer}</footer> : null}
      </D.Content>
    </D.Portal>
  );
}
