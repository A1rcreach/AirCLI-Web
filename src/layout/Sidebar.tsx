import { clsx } from "clsx";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { BrandMark } from "../brand/BrandMark";
import { useI18n } from "../i18n/i18n-context";
import { describeCause, useAvailability } from "../access";
import type { ModuleManifest } from "../modules/module-manifest";
import { findModuleByPath, MODULES, NAV_GROUPS } from "../modules/registry";
import { Tooltip } from "../components/base/Tooltip";
import { useShell } from "./shell-context";
import { ScrollRegion } from "./ScrollRegion";
import { AppLink, useCurrentRoute } from "../routing";

/** 侧栏导航：品牌、分组导航（独立滚动）、收起按钮。收起时只留图标，名称进提示。 */
export function Sidebar() {
  const i18n = useI18n();
  const { t } = i18n;
  const { sidebarCollapsed: collapsed, setSidebarCollapsed, narrow } = useShell();
  const compact = collapsed && !narrow;

  return (
    <nav aria-label={t("app.name")} className="flex h-full flex-col border-r border-line-subtle bg-(--sidebar-bg) backdrop-blur-(--surface-blur) [--scroll-fade:var(--sidebar-bg)]">
      <div className={clsx("flex h-(--layout-header-height) shrink-0 items-center gap-2.5", compact ? "justify-center" : "px-4")}>
        <BrandMark size={compact ? 32 : 30} />
        {compact ? null : (
          <span className="flex items-baseline gap-2">
            <BrandMark variant="wordmark" size={30} label={t("app.name")} className="-ml-3 -mr-4" />
            <span className="font-mono text-2xs text-fg-tertiary">{t("app.console")}</span>
          </span>
        )}
      </div>
      <ScrollRegion className={clsx("pb-4", compact ? "px-2" : "px-3")}>
        {NAV_GROUPS.map((group) => {
          const items = MODULES.filter((m) => m.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group} className="mt-4 first:mt-1">
              {compact ? <div className="mx-auto mb-2 h-px w-6 bg-line-subtle" /> : <p className="type-overline mb-1.5 px-2">{t(`nav.group.${group}` as Parameters<typeof t>[0])}</p>}
              <ul className="flex flex-col gap-0.5">
                {items.map((m) => (
                  <NavItem key={m.id} module={m} compact={compact} />
                ))}
              </ul>
            </div>
          );
        })}
      </ScrollRegion>
      {narrow ? null : (
        <div className={clsx("flex shrink-0 border-t border-line-subtle p-2", compact ? "justify-center" : "justify-end")}>
          <Tooltip side="right" content={<span>{t("shell.toggleSidebar")} · Ctrl \\</span>}>
            <button
              type="button"
              aria-label={t("shell.toggleSidebar")}
              aria-pressed={collapsed}
              onClick={() => setSidebarCollapsed(!collapsed)}
              className="rounded-sm p-1.5 text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg"
            >
              {collapsed ? <PanelLeftOpen aria-hidden className="size-4" /> : <PanelLeftClose aria-hidden className="size-4" />}
            </button>
          </Tooltip>
        </div>
      )}
    </nav>
  );
}

const ITEM = "group relative flex h-8 items-center gap-2.5 rounded-md text-sm transition-[background-color,color] duration-fast ease-out";

/** 导航项：始终显示；无权时是可聚焦的 aria-disabled 元素（不是链接），悬停或聚焦显示原因，不用锁图标。 */
function NavItem({ module: m, compact }: { module: ModuleManifest; compact: boolean }) {
  const i18n = useI18n();
  const { t } = i18n;
  const label = t(m.titleKey);
  const a = useAvailability(m.requires ?? "identity.whoami");
  const denial = m.requires !== null && a.state === "unavailable" ? describeCause(a.cause, i18n) : undefined;
  const Icon = m.icon;
  if (denial) {
    return (
      <li>
        <Tooltip side="right" content={label + " · " + denial}>
          <span role="link" tabIndex={0} aria-disabled="true" aria-label={label} aria-description={denial} className={clsx(ITEM, compact ? "justify-center" : "px-2", "cursor-not-allowed text-fg-disabled outline-none focus-visible:ring-2 focus-visible:ring-accent")}>
            <Icon aria-hidden className="size-4 shrink-0 text-fg-disabled" strokeWidth={1.75} />
            {compact ? null : <span className="truncate">{label}</span>}
          </span>
        </Tooltip>
      </li>
    );
  }
  const { pathname } = useCurrentRoute();
  const isActive = findModuleByPath(pathname)?.id === m.id;
  const link = (
    <AppLink
      to={m.path}
      exact
      aria-label={compact ? label : undefined}
      aria-current={isActive ? "page" : undefined}
      className={clsx(ITEM, compact ? "justify-center" : "px-2", isActive ? "bg-(--sidebar-item-bg-active) text-fg" : "text-fg-secondary hover:bg-(--sidebar-item-bg-hover) hover:text-fg")}
    >
      <span
        aria-hidden
        className={clsx(
          "absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-accent shadow-[0_0_10px_var(--color-accent-glow)] transition-[opacity,transform] duration-normal ease-spring",
          isActive ? "scale-y-100 opacity-100" : "scale-y-0 opacity-0",
          compact && "-left-2",
        )}
      />
      <Icon aria-hidden className={clsx("size-4 shrink-0", isActive ? "text-accent-fg" : "text-fg-tertiary group-hover:text-fg-secondary")} strokeWidth={1.75} />
      {compact ? null : <span className="truncate">{label}</span>}
    </AppLink>
  );
  return <li>{compact ? <Tooltip side="right" content={label}>{link}</Tooltip> : link}</li>;
}
