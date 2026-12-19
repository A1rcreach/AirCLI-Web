import { clsx } from "clsx";
import type {
  ButtonSkinProps,
  CardSkinProps,
  OverlaySkinProps,
  SidebarChromeSkinProps,
  TopbarChromeSkinProps,
} from "../../types";

/** 玻璃主控胶囊按钮皮肤：完整透传 Headless 禁用、ARIA 与不可用提示逻辑，只接管光学胶囊视觉壳。 */
export function GlassButtonSkin({
  ref,
  part,
  variant,
  size,
  loading,
  blocked,
  defaultClassName,
  className,
  children,
  ...rest
}: ButtonSkinProps) {
  return (
    <button
      ref={ref}
      data-part={part}
      data-glass-skin="capsule"
      data-variant={variant}
      data-size={size}
      data-loading={loading ? "true" : undefined}
      data-blocked={blocked ? "true" : undefined}
      className={clsx(defaultClassName, "ac-glass-capsule", className)}
      {...rest}
    >
      {children}
    </button>
  );
}

/** 晶体浮层皮肤（下拉菜单 / 对话框）：保留 Radix asChild 焦点陷阱与键盘语义。 */
export function GlassOverlaySkin({
  ref,
  surface,
  part,
  width,
  narrow,
  defaultClassName,
  className,
  children,
  ...rest
}: OverlaySkinProps) {
  return (
    <div
      ref={ref}
      data-surface={surface}
      data-part={part}
      data-glass-skin="overlay"
      data-width={width}
      data-narrow={narrow ? "true" : undefined}
      className={clsx(defaultClassName, "ac-glass-overlay", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

/** 悬浮通透侧栏壳层皮肤。 */
export function GlassSidebarChromeSkin({
  surface,
  part,
  collapsed,
  narrow,
  ariaLabel,
  defaultClassName,
  children,
}: SidebarChromeSkinProps) {
  return (
    <nav
      aria-label={ariaLabel}
      data-surface={surface}
      data-part={part}
      data-glass-skin="sidebar"
      data-collapsed={collapsed ? "true" : undefined}
      data-narrow={narrow ? "true" : undefined}
      className={clsx(defaultClassName, "ac-glass-chrome-sidebar")}
    >
      {children}
    </nav>
  );
}

/** 悬浮通透顶栏壳层皮肤。 */
export function GlassTopbarChromeSkin({
  surface,
  part,
  narrow,
  defaultClassName,
  children,
}: TopbarChromeSkinProps) {
  return (
    <header
      data-surface={surface}
      data-part={part}
      data-glass-skin="topbar"
      data-narrow={narrow ? "true" : undefined}
      className={clsx(defaultClassName, "ac-glass-chrome-topbar")}
    >
      {children}
    </header>
  );
}

/** 克制高可读玻璃内容卡片皮肤：确保数据表格、指标数字与图表锐利清晰，不叠加液体折射扭曲。 */
export function GlassCardSkin({
  ref,
  surface,
  part,
  as: Tag,
  interactive,
  defaultClassName,
  className,
  children,
  ...rest
}: CardSkinProps) {
  return (
    <Tag
      ref={ref as never}
      data-surface={surface}
      data-part={part}
      data-glass-skin="card"
      data-interactive={interactive ? "true" : undefined}
      className={clsx(defaultClassName, "ac-glass-panel-card", className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}
