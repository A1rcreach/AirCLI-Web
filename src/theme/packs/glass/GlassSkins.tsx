import type {
  SidebarChromeSkinProps,
  TopbarChromeSkinProps,
} from "../../types";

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
      className={defaultClassName}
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
      className={defaultClassName}
    >
      {children}
    </header>
  );
}
