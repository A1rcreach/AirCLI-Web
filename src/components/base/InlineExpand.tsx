import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { clsx } from "clsx";
import { useMotionReduced } from "../../primitive/reduced-motion";
import { DirtyDismissBar, OverlayCloseButton } from "./overlay-frame";
import { useDirtyDismiss } from "./use-dirty-dismiss";

export interface InlineExpandProps {
  /** 受控展开状态 */
  open?: boolean;
  /** 非受控初始状态 */
  defaultOpen?: boolean;
  /** 展开/收起回调 */
  onOpenChange?: (open: boolean) => void;
  /** 区域 DOM id（用于触发按钮的 aria-controls 绑定） */
  id?: string;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  /** 头部右侧自定义操作（显示在关闭按钮左侧） */
  actions?: ReactNode;
  /** 标准卡片底栏 */
  footer?: ReactNode;
  /** 是否有未保存表单输入；为 true 时关闭按钮与 Escape 均触发内联确认 */
  dirty?: boolean;
  onDirtyDismiss?: () => void;
  dirtyTitle?: ReactNode;
  dirtyDescription?: ReactNode;
  /** 收起动画完成后卸载内部内容以清零旧校验错误与陈旧状态，默认 true */
  unmountOnExit?: boolean;
  /** 展开后自动聚焦首个可编辑输入控件，默认 true */
  autoFocusFirst?: boolean;
  /** 展开后平滑滚动至可视区，默认 true */
  scrollIntoView?: boolean;
  /** 收起或按 Escape 后归还焦点的触发按钮引用 */
  returnFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
}

const FIRST_FOCUSABLE_SELECTOR = [
  'input:not([disabled]):not([type="hidden"])',
  "textarea:not([disabled])",
  "select:not([disabled])",
  '[contenteditable="true"]',
  'button:not([disabled]):not([data-inline-expand-close="true"])',
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

const EXPAND_EASE = [0.22, 1, 0.36, 1] as const;

/**
 * 受控内联展开卡片：
 * 与原生非受控 Disclosure（低频渐进披露）严格分工，专门承接页面内就地新增/配置/编辑展开卡片。
 * 特性：平滑高度展开/收起推开下方内容、收起卸载清状态、未保存脏态保护、自动聚焦与归还焦点、完整区域无障碍语义。
 */
export function InlineExpand({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  id: idProp,
  title,
  description,
  icon,
  actions,
  footer,
  dirty = false,
  onDirtyDismiss,
  dirtyTitle,
  dirtyDescription,
  unmountOnExit = true,
  autoFocusFirst = true,
  scrollIntoView = true,
  returnFocusRef,
  className,
  children,
}: InlineExpandProps) {
  const isControlled = openProp !== undefined;
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isOpen = isControlled ? openProp : uncontrolledOpen;

  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  const { confirming, requestDismiss, confirmDiscard, cancelDiscard } = useDirtyDismiss({
    dirty,
    open: isOpen,
    onDismiss: () => setOpen(false),
    onDirtyDismiss,
  });

  const reducedMotion = useMotionReduced();
  const autoId = useId();
  const regionId = idProp ?? autoId;
  const titleId = `${regionId}-title`;
  const sectionRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const prevOpenRef = useRef(isOpen);

  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = isOpen;

    if (!wasOpen && isOpen) {
      if (scrollIntoView) {
        sectionRef.current?.scrollIntoView?.({
          block: "nearest",
          behavior: reducedMotion ? "auto" : "smooth",
        });
      }
      if (autoFocusFirst) {
        const target = bodyRef.current?.querySelector<HTMLElement>(FIRST_FOCUSABLE_SELECTOR);
        target?.focus({ preventScroll: true });
      }
    } else if (wasOpen && !isOpen) {
      returnFocusRef?.current?.focus();
    }
  }, [isOpen, autoFocusFirst, scrollIntoView, reducedMotion, returnFocusRef]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.stopPropagation();
      requestDismiss();
    },
    [requestDismiss],
  );

  const transition = reducedMotion
    ? { duration: 0 }
    : { duration: 0.24, ease: EXPAND_EASE };

  const cardContent = (
    <section
      ref={sectionRef}
      id={regionId}
      role="region"
      aria-labelledby={titleId}
      data-surface="panel"
      data-part="inline-expand"
      onKeyDown={handleKeyDown}
      className={clsx(
        "overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) bg-(image:--card-sheen) shadow-(--card-shadow)",
        className,
      )}
    >
      <header className="flex items-start justify-between gap-3 border-b border-line-subtle bg-(image:--card-head-bg) px-5 py-3.5">
        <div className="flex min-w-0 items-start gap-2.5">
          {icon ? <span className="mt-0.5 shrink-0 text-accent-fg">{icon}</span> : null}
          <div className="min-w-0">
            <h3 id={titleId} className="type-title text-fg">
              {title}
            </h3>
            {description ? <p className="mt-0.5 text-xs text-fg-tertiary">{description}</p> : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {actions}
          <span data-inline-expand-close="true">
            <OverlayCloseButton onClick={requestDismiss} />
          </span>
        </div>
      </header>
      {confirming ? (
        <DirtyDismissBar
          title={dirtyTitle}
          description={dirtyDescription}
          onKeepEditing={() => {
            cancelDiscard();
            const target = bodyRef.current?.querySelector<HTMLElement>(FIRST_FOCUSABLE_SELECTOR) ?? sectionRef.current;
            target?.focus({ preventScroll: true });
          }}
          onDiscard={confirmDiscard}
        />
      ) : null}
      <div ref={bodyRef} className="px-5 py-4 text-sm text-fg-secondary">
        {children}
      </div>
      {footer ? (
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line-subtle bg-(--table-head-bg) px-5 py-3">
          {footer}
        </footer>
      ) : null}
    </section>
  );

  if (unmountOnExit) {
    return (
      <AnimatePresence initial={false}>
        {isOpen ? (
          <m.div
            key="inline-expand-shell"
            data-inline-expand-wrapper=""
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={transition}
            className="overflow-hidden"
          >
            {cardContent}
          </m.div>
        ) : null}
      </AnimatePresence>
    );
  }

  return (
    <m.div
      data-inline-expand-wrapper=""
      initial={false}
      animate={isOpen ? { height: "auto", opacity: 1 } : { height: 0, opacity: 0 }}
      transition={transition}
      aria-hidden={!isOpen}
      inert={!isOpen ? true : undefined}
      className="overflow-hidden"
    >
      {cardContent}
    </m.div>
  );
}
