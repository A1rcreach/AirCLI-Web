import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import { createElement, type ReactNode } from "react";
import * as m from "motion/react-m";
import { SPRING_DRAWER, SPRING_POPOVER } from "../../primitive/motion";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { useThemeSkin } from "../../theme/theme-context";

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

/** 与 Tailwind narrow 断点（≥ 40rem）一致：窄屏对话框是底部抽屉 */
function narrowViewport(): boolean {
  try {
    return !(globalThis.matchMedia?.("(min-width: 40rem)").matches ?? true);
  } catch {
    return false;
  }
}

const widths = {
  sm: "narrow:w-[min(400px,calc(100vw-32px))]",
  md: "narrow:w-[min(560px,calc(100vw-32px))]",
  lg: "narrow:w-[min(760px,calc(100vw-32px))]",
};

/**
 * 对话框：窄屏从底部升起成抽屉（贴合拇指、尊重安全区）；宽屏居中浮层。
 * 头与底固定，只有中间滚动；最大高度限制避免盖住整屏状态栏以外的区域。
 */
export function DialogContent({ title, description, children, footer, width = "md" }: DialogContentProps) {
  const { t } = useI18n();
  const overlaySkin = useThemeSkin("overlay");
  const isNarrow = narrowViewport();
  const defaultClassName = clsx(
    "fixed z-(--z-overlay) flex flex-col overflow-hidden border border-transparent material-rim bg-(--overlay-bg) shadow-(--overlay-shadow) outline-none",
    // 手机：底部抽屉
    "inset-x-0 bottom-0 max-h-[min(92dvh,720px)] rounded-t-2xl border-b-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
    // 宽屏：居中卡片
    "narrow:inset-x-auto narrow:bottom-auto narrow:left-1/2 narrow:top-1/2 narrow:max-h-[min(640px,85dvh)] narrow:-translate-x-1/2 narrow:-translate-y-1/2 narrow:rounded-xl narrow:border narrow:pb-0",
    widths[width],
  );

  const inner = (
    <>
      <div aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-fg-disabled/50 narrow:hidden" />
      <header className="flex items-start justify-between gap-4 border-b border-line-subtle bg-(image:--card-head-bg) px-5 py-4">
        <div className="min-w-0">
          <D.Title className="type-title text-fg">{title}</D.Title>
          {description ? <D.Description className="mt-1 text-sm text-fg-secondary">{description}</D.Description> : <D.Description className="sr-only">{title}</D.Description>}
        </div>
        <D.Close aria-label={t("dialog.close")} data-sound="close" className="-mr-1 grid size-9 shrink-0 place-items-center rounded-md text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg narrow:size-8">
          <X aria-hidden className="size-4" />
        </D.Close>
      </header>
      {children ? <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 text-sm text-fg-secondary">{children}</div> : null}
      {footer ? <footer className="flex flex-col-reverse gap-2 border-t border-line-subtle bg-(--table-head-bg) px-5 py-3 narrow:flex-row narrow:justify-end">{footer}</footer> : null}
    </>
  );

  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-(--z-overlay) bg-scrim backdrop-blur-sm animate-overlay-in" />
      <D.Content asChild>
        {overlaySkin ? (
          createElement(
            overlaySkin,
            {
              surface: "overlay",
              part: "dialog",
              width,
              narrow: isNarrow,
              defaultClassName,
              "data-surface": "overlay",
              "data-part": "dialog",
            },
            inner,
          )
        ) : (
          <m.div
            data-surface="overlay"
            data-part="dialog"
            // 展开用弹簧物理：手机底部抽屉带重量地升起（drawer），宽屏居中卡片轻微回弹落位（popover）。
            // 位移写在独立的 translate 属性上，不覆盖外层用于居中的 transform。
            initial={isNarrow ? { opacity: 0.4, translate: "0px 48px" } : { opacity: 0, scale: 0.94, translate: "0px 10px" }}
            animate={{ opacity: 1, scale: 1, translate: "0px 0px" }}
            transition={isNarrow ? SPRING_DRAWER : SPRING_POPOVER}
            className={defaultClassName}
          >
            {inner}
          </m.div>
        )}
      </D.Content>
    </D.Portal>
  );
}
