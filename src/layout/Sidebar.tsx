import { createElement, type ReactNode } from "react";
import * as Motion from "motion/react-m";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../i18n/i18n-context";
import { useThemeSkin } from "../theme/theme-context";
import { SPRING_SNAPPY } from "../primitive/motion";
import { Tooltip } from "../components/base/Tooltip";
import { AppLink, useRoutePreload } from "../navigation";
import { useIntentPrefetch } from "../primitive/perf";
import { BrandMark, BrandWordmark } from "../brand";
import { useShell } from "./shell-context";
import type { NavItem, NavSection } from "./nav-types";

export interface SidebarProps {
  /** 单层静态分组导航结构（零折叠手风琴） */
  sections: readonly NavSection[];
  /** 仅窄屏抽屉遮盖顶栏时的轻量作用域提示（桌面端不重复渲染） */
  drawerScopeLabel?: string;
  /** 导航地标名称 */
  ariaLabel?: string;
  /** 抽屉模式：永远展开，不显示折叠按钮 */
  drawer?: boolean;
  /** 可选底部补充区 */
  footer?: ReactNode;
}

/**
 * 极简单层侧栏：仅在单机工作区（静态分组二级导航）与平台治理（7 项平铺目录）中出现，全局态不渲染。
 * 严格遵循零折叠手风琴、零收藏/最近堆叠原则。
 */
export function Sidebar({ sections, drawerScopeLabel, ariaLabel = "AirCreach", drawer = false, footer }: SidebarProps) {
  const { t } = useI18n();
  const { sidebarCollapsed, setSidebarCollapsed, setNavOpen, narrow } = useShell();
  const compact = !drawer && sidebarCollapsed;
  const sidebarChromeSkin = useThemeSkin("sidebarChrome");
  const defaultClassName = "flex h-full flex-col bg-page select-none";
  const visibleSections = sections.filter((section) => section.items.length > 0);

  const content = (
    <>
      <div
        className={clsx(
          "flex h-(--layout-header-height) shrink-0 items-center gap-2.5 px-3",
          compact && "justify-center px-0",
        )}
      >
        <AppLink
          to="/overview"
          aria-label="AirCreach"
          className="inline-flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <BrandMark size={26} />
          {!compact ? (
            <BrandWordmark size={11} className="text-fg" />
          ) : null}
        </AppLink>
      </div>

      {drawer && drawerScopeLabel ? (
        <div className="px-4 pb-1.5 pt-1 text-xs font-medium text-fg-tertiary">
          <span className="block truncate">{drawerScopeLabel}</span>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-1.5">
        <div className={clsx("flex flex-col", compact ? "gap-0.5" : "gap-3")}>
          {visibleSections.map((section, idx) => (
            <div key={section.id} data-nav-section={section.id}>
              {compact && idx > 0 ? (
                <div aria-hidden className="mx-2 my-1.5 h-px bg-line-subtle/60" />
              ) : null}
              {!compact && section.title ? (
                <div
                  role="presentation"
                  className="px-2.5 pb-1 pt-0.5 text-2xs font-medium uppercase tracking-wider text-fg-tertiary/75"
                >
                  <span className="block truncate">{section.title}</span>
                </div>
              ) : null}
              <ul aria-label={section.title} className="flex flex-col gap-0.5">
                {section.items.map((item) => (
                  <FlatNavItem key={item.id} item={item} compact={compact} onNavigate={() => setNavOpen(false)} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {footer ? <div className="shrink-0 px-2 py-2">{footer}</div> : null}

      {!drawer ? (
        <div className="flex shrink-0 items-center border-t border-line-subtle/60 p-2">
          <Tooltip content={t("shell.toggleSidebar")} side="right">
            <button
              type="button"
              aria-label={t("shell.toggleSidebar")}
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className={clsx(
                "inline-flex h-8 items-center justify-center rounded-md text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg",
                compact ? "w-full" : "ml-auto size-8",
              )}
            >
              {compact ? <PanelLeftOpen aria-hidden className="size-4" /> : <PanelLeftClose aria-hidden className="size-4" />}
            </button>
          </Tooltip>
        </div>
      ) : null}
    </>
  );

  if (sidebarChromeSkin) {
    return createElement(sidebarChromeSkin, {
      surface: "chrome",
      part: "sidebar",
      collapsed: compact,
      narrow,
      ariaLabel,
      defaultClassName,
      children: content,
    });
  }

  return (
    <nav aria-label={ariaLabel} data-surface="chrome" data-part="sidebar" className={defaultClassName}>
      {content}
    </nav>
  );
}

function FlatNavItem({ item, compact, onNavigate }: { item: NavItem; compact: boolean; onNavigate: () => void }) {
  const Icon = item.icon;
  const preloadRoute = useRoutePreload();
  const prefetchProps = useIntentPrefetch({
    key: `nav:${item.path}:${item.params ? JSON.stringify(item.params) : ""}`,
    enabled: !item.active && !item.disabledReason,
    prefetch: () => preloadRoute({ to: item.path, params: item.params }),
  });

  if (item.disabledReason) {
    const disabledEl = (
      <span
        role="link"
        aria-disabled="true"
        aria-label={item.title}
        aria-description={item.disabledReason}
        tabIndex={0}
        className={clsx(
          "flex h-9 cursor-not-allowed items-center gap-2.5 rounded-lg px-2.5 text-sm text-fg-disabled outline-none focus-visible:ring-2 focus-visible:ring-accent",
          compact && "justify-center px-0",
        )}
      >
        <Icon aria-hidden className="size-4 shrink-0" />
        {!compact ? <span className="truncate">{item.title}</span> : null}
      </span>
    );
    return (
      <li>
        <Tooltip content={item.disabledReason} side="right">
          {disabledEl}
        </Tooltip>
      </li>
    );
  }

  const link = (
    <div onClick={onNavigate} {...prefetchProps}>
      <AppLink
        to={item.path}
        params={item.params}
        exact={item.exact}
        data-sound="switch"
        aria-current={item.active ? "page" : undefined}
        data-state={item.active ? "active" : "idle"}
        className={clsx(
          "relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-[background-color,color,box-shadow] duration-fast ease-out outline-none focus-visible:ring-2 focus-visible:ring-accent",
          compact && "justify-center px-0",
          item.active
            ? "bg-(image:--sidebar-item-bg-active) font-medium text-fg shadow-(--sidebar-item-shadow-active)"
            : "text-fg-secondary hover:bg-(--sidebar-item-bg-hover) hover:text-fg",
        )}
      >
        {item.active ? (
          <Motion.span
            layoutId="sidebar-active-pill"
            transition={SPRING_SNAPPY}
            aria-hidden
            className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-accent-fg shadow-[0_0_10px_var(--brand-star-glow)]"
          />
        ) : null}
        <Icon aria-hidden className={clsx("size-4 shrink-0", item.active ? "text-accent-fg" : "text-fg-tertiary")} />
        {!compact ? <span className="truncate">{item.title}</span> : null}
      </AppLink>
    </div>
  );

  return (
    <li>
      {compact ? (
        <Tooltip content={item.title} side="right">
          {link}
        </Tooltip>
      ) : (
        link
      )}
    </li>
  );
}
