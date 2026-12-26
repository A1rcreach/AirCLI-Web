import type { PointerEventHandler, ReactNode } from "react";
import { clsx } from "clsx";
import { AlertTriangle, X } from "lucide-react";
import { useUILocale } from "./ui-locale-context";
import { Button } from "./Button";
import { OVERLAY_CLOSE_BUTTON_CLASS } from "./overlay-styles";

/** 底部 Sheet 顶部拖拽指示条（可绑定拖拽手势） */
export function OverlayDragHandle({
  className,
  interactive = false,
  onPointerDown,
}: {
  className?: string;
  interactive?: boolean;
  onPointerDown?: PointerEventHandler<HTMLDivElement>;
}) {
  return (
    <div
      data-overlay-drag-handle=""
      aria-hidden
      onPointerDown={onPointerDown}
      className={clsx(
        "flex shrink-0 justify-center pt-2 pb-1",
        interactive && "touch-none cursor-grab active:cursor-grabbing",
        className,
      )}
    >
      <span className="h-1 w-10 rounded-full bg-fg-disabled/50" />
    </div>
  );
}

/** 浮层共享固定头部：由调用方传入 Radix Title/Description/Close 槽位，保持语义与样式单一真相源 */
export function OverlayHeader({
  titleSlot,
  descriptionSlot,
  aside,
  closeSlot,
  onPointerDown,
  className,
}: {
  titleSlot: ReactNode;
  descriptionSlot?: ReactNode;
  aside?: ReactNode;
  closeSlot?: ReactNode;
  onPointerDown?: PointerEventHandler<HTMLElement>;
  className?: string;
}) {
  return (
    <header
      onPointerDown={onPointerDown}
      className={clsx(
        "flex shrink-0 items-start justify-between gap-4 border-b border-line-subtle bg-(image:--card-head-bg) px-5 py-4",
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {titleSlot}
          {aside ? <div className="shrink-0">{aside}</div> : null}
        </div>
        {descriptionSlot}
      </div>
      {closeSlot}
    </header>
  );
}

/** 浮层共享标准关闭按钮（用于需要拦截脏态关闭的按钮场景） */
export function OverlayCloseButton({
  onClick,
  label,
}: {
  onClick: () => void;
  label?: string;
}) {
  const labels = useUILocale();
  return (
    <button
      type="button"
      aria-label={label ?? labels.dialogClose}
      data-sound="close"
      onClick={onClick}
      className={OVERLAY_CLOSE_BUTTON_CLASS}
    >
      <X aria-hidden className="size-4" />
    </button>
  );
}

/** 浮层共享可滚动正文区 */
export function OverlayBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={clsx("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 text-sm text-fg-secondary", className)}>
      {children}
    </div>
  );
}

/** 浮层共享固定底栏（窄屏纵向全宽栈，宽屏右对齐横排） */
export function OverlayFooter({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <footer
      className={clsx(
        "flex shrink-0 flex-col-reverse gap-2 border-t border-line-subtle bg-(--table-head-bg) px-5 py-3 narrow:flex-row narrow:justify-end",
        className,
      )}
    >
      {children}
    </footer>
  );
}

/** 未保存变更内联确认条：供 Drawer 与 InlineExpand 共享 */
export function DirtyDismissBar({
  title,
  description,
  onKeepEditing,
  onDiscard,
  className,
}: {
  title?: ReactNode;
  description?: ReactNode;
  onKeepEditing: () => void;
  onDiscard: () => void;
  className?: string;
}) {
  const labels = useUILocale();
  return (
    <div
      role="alert"
      data-dirty-dismiss-bar=""
      className={clsx(
        "flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-state-warning/35 bg-state-warning/10 px-5 py-2.5 text-xs",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2 text-fg">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-state-warning" />
        <div className="min-w-0">
          <p className="font-medium text-fg">{title ?? labels.dialogUnsavedTitle}</p>
          <p className="text-fg-secondary">{description ?? labels.dialogUnsavedDescription}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button size="sm" variant="ghost" onClick={onKeepEditing}>
          {labels.dialogKeepEditing}
        </Button>
        <Button size="sm" variant="danger" onClick={onDiscard}>
          {labels.dialogDiscard}
        </Button>
      </div>
    </div>
  );
}
