import { NavLink } from "react-router";
import { clsx } from "clsx";
import { Lock, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import mark from "../assets/brand/mark.svg";
import { useI18n } from "../i18n/i18n-context";
import { useSession } from "../access/access-context";
import { decide } from "../access/model";
import { describeDenial } from "../access/denial-message";
import { MODULES, NAV_GROUPS } from "../modules/registry";
import { Tooltip } from "../components/base/Tooltip";
import { useShell } from "./shell-context";
import { ScrollRegion } from "./ScrollRegion";

/** 侧栏导航：品牌、分组导航（独立滚动）、收起按钮。收起时只留图标，名称进提示。 */
export function Sidebar() {
  const { t } = useI18n();
  const session = useSession();
  const { sidebarCollapsed: collapsed, setSidebarCollapsed, narrow } = useShell();
  const compact = collapsed && !narrow;

  return (
    <nav aria-label={t("app.name")} className="flex h-full flex-col border-r border-line-subtle bg-(--sidebar-bg) [--scroll-fade:var(--sidebar-bg)]">
      <div className={clsx("flex h-(--layout-header-height) shrink-0 items-center gap-2.5", compact ? "justify-center" : "px-4")}>
        <img src={mark} alt="" width={22} height={22} className="drop-shadow-[0_0_8px_var(--color-accent-glow)]" />
        {compact ? null : (
          <span className="flex items-baseline gap-2">
            <span className="font-display text-[15px] font-semibold tracking-wordmark text-fg">{t("app.name")}</span>
            <span className="font-mono text-[11px] text-fg-tertiary">{t("app.product")}</span>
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
                {items.map((m) => {
                  const Icon = m.icon;
                  const label = t(m.titleKey);
                  const decision = m.readPermission ? decide(session, { permission: m.readPermission, write: false }) : null;
                  const denial = decision && !decision.allowed ? describeDenial(decision.reason, t) : undefined;
                  const link = (
                    <NavLink
                      to={m.path}
                      aria-label={compact ? label : undefined}
                      aria-description={denial}
                      className={({ isActive }) =>
                        clsx(
                          "group relative flex h-8 items-center gap-2.5 rounded-md text-sm transition-[background-color,color] duration-fast ease-out",
                          compact ? "justify-center" : "px-2",
                          isActive ? "bg-(--sidebar-item-bg-active) text-fg" : "text-fg-secondary hover:bg-(--sidebar-item-bg-hover) hover:text-fg",
                          denial && "text-fg-tertiary",
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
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
                          {!compact && denial ? <Lock aria-hidden className="ml-auto size-3 text-fg-disabled" strokeWidth={2} /> : null}
                        </>
                      )}
                    </NavLink>
                  );
                  return <li key={m.id}>{compact || denial ? <Tooltip side="right" content={denial ? `${label} · ${denial}` : label}>{link}</Tooltip> : link}</li>;
                })}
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
