/** Dialog 宽屏尺寸阶梯 */
export const DIALOG_WIDTH_CLASSES = {
  sm: "narrow:w-[min(400px,calc(100vw-32px))]",
  md: "narrow:w-[min(560px,calc(100vw-32px))]",
  lg: "narrow:w-[min(760px,calc(100vw-32px))]",
} as const;

export type DialogWidth = keyof typeof DIALOG_WIDTH_CLASSES;

/** Drawer 左右侧滑宽度阶梯（始终钳制在视口内防溢出） */
export const DRAWER_HORIZONTAL_SIZE_CLASSES = {
  sm: "w-[min(360px,calc(100vw-24px))]",
  md: "w-[min(480px,calc(100vw-24px))]",
  lg: "w-[min(640px,calc(100vw-24px))]",
  xl: "w-[min(820px,calc(100vw-24px))]",
} as const;

/** Drawer 底部 Sheet 高度阶梯（始终钳制 <= min(92dvh, 760px)） */
export const DRAWER_BOTTOM_SIZE_CLASSES = {
  sm: "max-h-[min(48dvh,420px)]",
  md: "max-h-[min(72dvh,600px)]",
  lg: "max-h-[min(86dvh,720px)]",
  xl: "max-h-[min(92dvh,760px)]",
} as const;

export type DrawerSize = keyof typeof DRAWER_HORIZONTAL_SIZE_CLASSES;

/** 浮层头部关闭按钮统一样式 */
export const OVERLAY_CLOSE_BUTTON_CLASS =
  "-mr-1 grid size-9 shrink-0 place-items-center rounded-md text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg narrow:size-8";
