import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import { createElement, type ReactNode } from "react";
import * as m from "motion/react-m";
import { clsx } from "clsx";
import { SPRING_DRAWER, SPRING_POPOVER } from "../../primitive/motion";
import { useMotionReduced } from "../../primitive/reduced-motion";
import { useNarrowViewport } from "../../primitive/viewport";
import { useI18n } from "../../i18n/i18n-context";
import { useThemeSkin } from "../../theme/theme-context";
import { OverlayBody, OverlayDragHandle, OverlayFooter, OverlayHeader } from "./overlay-frame";
import { DIALOG_WIDTH_CLASSES, OVERLAY_CLOSE_BUTTON_CLASS, type DialogWidth } from "./overlay-styles";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

interface DialogContentProps {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  width?: DialogWidth;
}

/**
 * 对话框：窄屏从底部升起成抽屉（贴合拇指、尊重安全区）；宽屏居中浮层。
 * 头与底固定，只有中间滚动；最大高度限制避免盖住整屏状态栏以外的区域。
 * 使用响应式 useNarrowViewport()，在打开状态下旋转屏幕或跨 640px 断点时实时同步。
 */
export function DialogContent({ title, description, children, footer, width = "md" }: DialogContentProps) {
  const { t } = useI18n();
  const overlaySkin = useThemeSkin("overlay");
  const isNarrow = useNarrowViewport();
  const reducedMotion = useMotionReduced();

  const defaultClassName = clsx(
    "fixed z-(--z-overlay) flex flex-col overflow-hidden border border-transparent material-overlay outline-none",
    // 手机：底部抽屉
    "inset-x-0 bottom-0 max-h-[min(92dvh,720px)] rounded-t-2xl border-b-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
    // 宽屏：居中卡片
    "narrow:inset-x-auto narrow:bottom-auto narrow:left-1/2 narrow:top-1/2 narrow:max-h-[min(640px,85dvh)] narrow:-translate-x-1/2 narrow:-translate-y-1/2 narrow:rounded-xl narrow:border narrow:pb-0",
    DIALOG_WIDTH_CLASSES[width],
  );

  const inner = (
    <>
      <OverlayDragHandle className="narrow:hidden" />
      <OverlayHeader
        titleSlot={<D.Title className="type-title text-fg">{title}</D.Title>}
        descriptionSlot={
          description ? (
            <D.Description className="mt-1 text-sm text-fg-secondary">{description}</D.Description>
          ) : (
            <D.Description className="sr-only">{title}</D.Description>
          )
        }
        closeSlot={
          <D.Close aria-label={t("dialog.close")} data-sound="close" className={OVERLAY_CLOSE_BUTTON_CLASS}>
            <X aria-hidden className="size-4" />
          </D.Close>
        }
      />
      {children ? <OverlayBody>{children}</OverlayBody> : null}
      {footer ? <OverlayFooter>{footer}</OverlayFooter> : null}
    </>
  );

  return (
    <D.Portal>
      <D.Overlay className="material-scrim fixed inset-0 z-(--z-overlay) animate-overlay-in" />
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
              "data-narrow": isNarrow ? "true" : undefined,
            },
            inner,
          )
        ) : (
          <m.div
            data-surface="overlay"
            data-part="dialog"
            data-narrow={isNarrow ? "true" : undefined}
            // 展开用弹簧物理：手机底部抽屉带重量地升起（drawer），宽屏居中卡片轻微回弹落位（popover）。
            initial={
              reducedMotion
                ? { opacity: 1 }
                : isNarrow
                  ? { opacity: 0.4, y: 48 }
                  : { opacity: 0, scale: 0.94, y: 10 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={reducedMotion ? { duration: 0 } : isNarrow ? SPRING_DRAWER : SPRING_POPOVER}
            className={defaultClassName}
          >
            {inner}
          </m.div>
        )}
      </D.Content>
    </D.Portal>
  );
}
