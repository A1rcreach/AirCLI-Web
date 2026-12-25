import { Dialog as D } from "radix-ui";
import { createElement, useCallback, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { AnimatePresence, useDragControls, type PanInfo } from "motion/react";
import * as m from "motion/react-m";
import { clsx } from "clsx";
import { SPRING_DRAWER } from "../../primitive/motion";
import { useMotionReduced } from "../../primitive/reduced-motion";
import { useNarrowViewport } from "../../primitive/viewport";
import { useThemeSkin } from "../../theme/theme-context";
import {
  DirtyDismissBar,
  OverlayBody,
  OverlayCloseButton,
  OverlayDragHandle,
  OverlayFooter,
  OverlayHeader,
} from "./overlay-frame";
import {
  DRAWER_BOTTOM_SIZE_CLASSES,
  DRAWER_HORIZONTAL_SIZE_CLASSES,
  type DrawerSize,
} from "./overlay-styles";
import { useDirtyDismiss } from "./use-dirty-dismiss";

export type DrawerSide = "right" | "left" | "bottom";
export type DrawerMode = "modal" | "non-modal";

export interface DrawerProps {
  /** 受控打开状态 */
  open?: boolean;
  /** 非受控初始状态 */
  defaultOpen?: boolean;
  /** 状态变化回调 */
  onOpenChange?: (open: boolean) => void;
  /** 可选触发器（自动经 Radix Dialog.Trigger 绑定无障碍与焦点归还） */
  trigger?: ReactNode;
  /** 宽屏滑出方向，默认右侧 */
  side?: DrawerSide;
  /** 窄屏（< 640px）行为：默认自动转为底部 Sheet，或保持同方向 */
  narrowSide?: "bottom" | "same";
  /** 尺寸阶梯，自动钳制在视口安全边界内 */
  size?: DrawerSize;
  /** modal：带遮罩与焦点陷阱；non-modal：无遮罩可操作底层列表，但仍为 fixed 浮层绝不挤压主内容 */
  mode?: DrawerMode;
  /** 是否有未保存变更；为 true 时关闭按钮、遮罩点击、Escape 与下滑手势均会触发二次确认 */
  dirty?: boolean;
  /** 自定义脏态关闭拦截；不传时使用内置内联确认条 */
  onDirtyDismiss?: () => void;
  dirtyTitle?: ReactNode;
  dirtyDescription?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** 标题右侧辅助槽位（步骤编号、状态徽标等） */
  headerAside?: ReactNode;
  footer?: ReactNode;
  className?: string;
  children?: ReactNode;
}

const EXIT_TRANSITION = { duration: 0.18, ease: [0.32, 0.72, 0, 1] as const };
const DRAG_DISMISS_OFFSET_PX = 96;
const DRAG_DISMISS_VELOCITY = 500;

function getSlideVariants(side: DrawerSide, reducedMotion: boolean) {
  if (reducedMotion) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1, transition: { duration: 0 } },
      exit: { opacity: 0, transition: { duration: 0 } },
    };
  }
  const hidden =
    side === "right"
      ? { x: "100%", opacity: 0.6 }
      : side === "left"
        ? { x: "-100%", opacity: 0.6 }
        : { y: "100%", opacity: 0.6 };
  return {
    initial: hidden,
    animate: { x: 0, y: 0, opacity: 1, transition: SPRING_DRAWER },
    exit: { ...hidden, transition: EXIT_TRANSITION },
  };
}

/**
 * 通用浮层抽屉：
 * - 经 Radix Dialog.Portal 渲染为纯 fixed 浮层，永远不占文档流、绝不挤压主内容；
 * - 支持 right / left / bottom 方向、窄屏自动底部 Sheet（含拖拽下拉关闭与安全区适配）；
 * - 支持 modal / non-modal 两种模态模式、脏数据关闭保护、以及完整 AnimatePresence 入退场动画。
 */
export function Drawer({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  trigger,
  side = "right",
  narrowSide = "bottom",
  size = "md",
  mode = "modal",
  dirty = false,
  onDirtyDismiss,
  dirtyTitle,
  dirtyDescription,
  title,
  description,
  headerAside,
  footer,
  className,
  children,
}: DrawerProps) {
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

  const isNarrow = useNarrowViewport();
  const reducedMotion = useMotionReduced();
  const overlaySkin = useThemeSkin("overlay");
  const dragControls = useDragControls();
  const contentRef = useRef<HTMLDivElement | null>(null);

  const effectiveSide: DrawerSide = isNarrow && narrowSide === "bottom" ? "bottom" : side;
  const isBottom = effectiveSide === "bottom";
  const canDragDismiss = isBottom && !reducedMotion;

  const startBottomDrag = useCallback(
    (e: PointerEvent<HTMLElement>) => {
      if (!canDragDismiss) return;
      if (e.target instanceof Element && e.target.closest("button, a, input, textarea, select, [role='button']")) {
        return;
      }
      dragControls.start(e);
    },
    [canDragDismiss, dragControls],
  );

  const handleDragEnd = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
      if (info.offset.y > DRAG_DISMISS_OFFSET_PX || info.velocity.y > DRAG_DISMISS_VELOCITY) {
        requestDismiss();
      }
    },
    [requestDismiss],
  );

  const positionClassName = clsx(
    "fixed z-(--z-overlay) flex flex-col outline-none",
    effectiveSide === "right" && ["inset-y-0 right-0", DRAWER_HORIZONTAL_SIZE_CLASSES[size]],
    effectiveSide === "left" && ["inset-y-0 left-0", DRAWER_HORIZONTAL_SIZE_CLASSES[size]],
    isBottom && ["inset-x-0 bottom-0", DRAWER_BOTTOM_SIZE_CLASSES[size]],
    "data-[state=closed]:pointer-events-none",
  );

  const surfaceClassName = clsx(
    "flex min-h-0 flex-1 flex-col overflow-hidden border border-transparent material-overlay",
    effectiveSide === "right" && "border-l border-line-subtle",
    effectiveSide === "left" && "border-r border-line-subtle",
    isBottom && "rounded-t-2xl border-t border-b-0 border-line-subtle pb-[max(0.75rem,env(safe-area-inset-bottom))]",
    className,
  );

  const variants = getSlideVariants(effectiveSide, reducedMotion);

  const inner = (
    <>
      {isBottom ? <OverlayDragHandle interactive={canDragDismiss} onPointerDown={startBottomDrag} /> : null}
      <OverlayHeader
        onPointerDown={isBottom ? startBottomDrag : undefined}
        className={isBottom && canDragDismiss ? "touch-none" : undefined}
        titleSlot={<D.Title className="type-title text-fg">{title}</D.Title>}
        descriptionSlot={
          description ? (
            <D.Description className="mt-1 text-sm text-fg-secondary">{description}</D.Description>
          ) : (
            <D.Description className="sr-only">{title}</D.Description>
          )
        }
        aside={headerAside}
        closeSlot={<OverlayCloseButton onClick={requestDismiss} />}
      />
      {confirming ? (
        <DirtyDismissBar
          title={dirtyTitle}
          description={dirtyDescription}
          onKeepEditing={() => {
            cancelDiscard();
            const firstFocusable = contentRef.current?.querySelector<HTMLElement>(
              'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [contenteditable="true"]',
            );
            (firstFocusable ?? contentRef.current)?.focus({ preventScroll: true });
          }}
          onDiscard={confirmDiscard}
        />
      ) : null}
      {children ? <OverlayBody>{children}</OverlayBody> : null}
      {footer ? <OverlayFooter>{footer}</OverlayFooter> : null}
    </>
  );

  return (
    <D.Root
      open={isOpen}
      modal={mode === "modal"}
      onOpenChange={(next) => {
        if (next) {
          setOpen(true);
        } else {
          requestDismiss();
        }
      }}
    >
      {trigger ? <D.Trigger asChild>{trigger}</D.Trigger> : null}
      <D.Portal forceMount>
        <AnimatePresence>
          {isOpen ? (
            <div key="drawer-layer" data-drawer-layer="">
              {mode === "modal" ? (
                <D.Overlay asChild forceMount>
                  <m.div
                    data-drawer-scrim=""
                    className="material-scrim fixed inset-0 z-(--z-overlay) data-[state=closed]:pointer-events-none"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1, transition: reducedMotion ? { duration: 0 } : { duration: 0.18 } }}
                    exit={{ opacity: 0, transition: reducedMotion ? { duration: 0 } : { duration: 0.16 } }}
                  />
                </D.Overlay>
              ) : null}
              <D.Content
                asChild
                forceMount
                onEscapeKeyDown={(event) => {
                  if (dirty) {
                    event.preventDefault();
                    requestDismiss();
                  }
                }}
                onPointerDownOutside={(event) => {
                  if (mode === "non-modal") {
                    event.preventDefault();
                    return;
                  }
                  if (dirty) {
                    event.preventDefault();
                    requestDismiss();
                  }
                }}
                onInteractOutside={(event) => {
                  if (mode === "non-modal") {
                    event.preventDefault();
                    return;
                  }
                  if (dirty) {
                    event.preventDefault();
                    requestDismiss();
                  }
                }}
              >
                <m.div
                  ref={contentRef}
                  data-surface={overlaySkin ? undefined : "overlay"}
                  data-part="drawer"
                  data-side={effectiveSide}
                  data-size={size}
                  data-mode={mode}
                  data-narrow={isNarrow ? "true" : undefined}
                  initial={variants.initial}
                  animate={variants.animate}
                  exit={variants.exit}
                  drag={canDragDismiss ? "y" : false}
                  dragListener={false}
                  dragControls={dragControls}
                  dragConstraints={canDragDismiss ? { top: 0 } : undefined}
                  dragElastic={canDragDismiss ? { top: 0.06, bottom: 0.45 } : undefined}
                  dragSnapToOrigin={canDragDismiss}
                  onDragEnd={canDragDismiss ? handleDragEnd : undefined}
                  className={overlaySkin ? positionClassName : clsx(positionClassName, surfaceClassName)}
                >
                  {overlaySkin
                    ? createElement(
                        overlaySkin,
                        {
                          surface: "overlay",
                          part: "drawer",
                          width: size,
                          narrow: isNarrow,
                          defaultClassName: surfaceClassName,
                          "data-surface": "overlay",
                          "data-part": "drawer",
                          "data-side": effectiveSide,
                          "data-narrow": isNarrow ? "true" : undefined,
                        },
                        inner,
                      )
                    : inner}
                </m.div>
              </D.Content>
            </div>
          ) : null}
        </AnimatePresence>
      </D.Portal>
    </D.Root>
  );
}
