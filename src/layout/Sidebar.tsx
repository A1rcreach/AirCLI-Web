import { useLayoutEffect, useRef, type RefObject } from "react";
import { clsx } from "clsx";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { BrandMark } from "../brand/BrandMark";
import { useI18n } from "../i18n/i18n-context";
import { describeCause, useAccessState, useAvailability } from "../access";
import type { ModuleManifest } from "../modules/module-manifest";
import { findModuleByPath, MODULES, NAV_GROUPS } from "../modules/registry";
import { Tooltip } from "../components/base/Tooltip";
import { useShell } from "./shell-context";
import { ScrollRegion } from "./ScrollRegion";
import { AppLink, useCurrentRoute } from "../routing";

/** 侧栏导航：品牌、分组导航（独立滚动）、底部节点上下文与收起按钮。侧栏直接落在画布上，和主区舞台分层；收起时只留图标，名称进提示。 */
export function Sidebar() {
  const i18n = useI18n();
  const { t } = i18n;
  const { sidebarCollapsed: collapsed, setSidebarCollapsed, narrow } = useShell();
  const compact = collapsed && !narrow;
  const { pathname } = useCurrentRoute();
  const listRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  useActiveIndicator(listRef, indicatorRef, pathname + (compact ? ":c" : ""));

  return (
    <nav aria-label={t("app.name")} className="flex h-full flex-col bg-(--sidebar-bg) [--scroll-fade:var(--color-bg-page)]">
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
        <div ref={listRef} className="relative">
          {/* 激活指示：唯一一枚胶囊（带左侧光条），在导航项之间平滑滑动，而不是每项各自闪现 */}
          <span
            ref={indicatorRef}
            aria-hidden
            data-nav-indicator=""
            className="pointer-events-none absolute inset-x-0 top-0 h-8 rounded-md bg-(--sidebar-item-bg-active) opacity-0 shadow-(--sidebar-item-shadow-active) transition-[transform,height,opacity] duration-slow ease-spring"
          >
            <span className={clsx("absolute top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-accent shadow-[0_0_10px_var(--color-accent-glow)]", compact ? "-left-2" : "-left-3")} />
          </span>
        {NAV_GROUPS.map((group) => {
          const items = MODULES.filter((m) => m.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group} className="mt-5 first:mt-1">
              {compact ? <div className="mx-auto mb-2 h-px w-6 bg-line-subtle" /> : <p className="type-overline mb-1.5 px-2.5 text-fg-tertiary/80">{t(`nav.group.${group}` as Parameters<typeof t>[0])}</p>}
              <ul className="flex flex-col gap-0.5">
                {items.map((m) => (
                  <NavItem key={m.id} module={m} compact={compact} />
                ))}
              </ul>
            </div>
          );
        })}
        </div>
      </ScrollRegion>
      <div className={clsx("flex shrink-0 flex-col gap-1.5 p-2", compact ? "items-center" : "")}>
        <NodeContext compact={compact} />
        {narrow ? null : (
          <Tooltip side="right" content={<span>{t("shell.toggleSidebar")} · Ctrl \\</span>}>
            <button
              type="button"
              aria-label={t("shell.toggleSidebar")}
              aria-pressed={collapsed}
              onClick={() => setSidebarCollapsed(!collapsed)}
              className={clsx("rounded-sm p-1.5 text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg", compact ? "" : "self-end")}
            >
              {collapsed ? <PanelLeftOpen aria-hidden className="size-4" /> : <PanelLeftClose aria-hidden className="size-4" />}
            </button>
          </Tooltip>
        )}
      </div>
    </nav>
  );
}

const ITEM = "group relative flex h-8 items-center gap-2.5 rounded-md text-sm transition-[background-color,color,box-shadow] duration-fast ease-out";

/** 把激活指示移到当前激活导航项（aria-current=page）的位置；key 变化（换页、收起侧栏）时重量。直接写指示元素的样式，不经过渲染。 */
function useActiveIndicator(listRef: RefObject<HTMLDivElement | null>, indicatorRef: RefObject<HTMLSpanElement | null>, key: string) {
  useLayoutEffect(() => {
    const el = indicatorRef.current;
    if (!el) return;
    const active = listRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    el.style.opacity = active ? "1" : "0";
    if (!active) return;
    el.style.transform = `translateY(${active.offsetTop}px)`;
    el.style.height = active.offsetHeight + "px";
  }, [listRef, indicatorRef, key]);
}

/** 节点上下文：当前连接的控制服务地址与连接状态；收起时只留状态灯。 */
function NodeContext({ compact }: { compact: boolean }) {
  const { t } = useI18n();
  const { online } = useAccessState();
  const host = globalThis.location?.host ?? "";
  const lamp = <span aria-hidden className={clsx("size-2 shrink-0 rounded-full", online ? "bg-state-success shadow-[0_0_0_3px_var(--color-success-tint)] animate-node-pulse" : "bg-state-danger")} />;
  const status = online ? t("status.connected") : t("shell.node.offline");
  if (compact)
    return (
      <Tooltip side="right" content={host + " · " + status}>
        <span tabIndex={0} aria-label={t("shell.node") + " " + host + " · " + status} className="grid size-8 place-items-center rounded-md outline-none">
          {lamp}
        </span>
      </Tooltip>
    );
  return (
    <div aria-label={t("shell.node")} role="group" className="flex items-center gap-2.5 rounded-lg border border-line-subtle bg-(--stage-bg) px-2.5 py-2 shadow-highlight">
      {lamp}
      <span className="flex min-w-0 flex-col">
        <span className="type-overline leading-tight">{t("shell.node")}</span>
        <span className="truncate font-mono text-xs text-fg-secondary">{host || "—"}</span>
      </span>
      <span className={clsx("ml-auto shrink-0 text-2xs", online ? "text-state-success" : "text-state-danger")}>{status}</span>
    </div>
  );
}

/** 导航项：始终显示；无权时是可聚焦的 aria-disabled 元素（不是链接），悬停或聚焦显示原因，不用锁图标。 */
function NavItem({ module: m, compact }: { module: ModuleManifest; compact: boolean }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { pathname } = useCurrentRoute();
  const label = t(m.titleKey);
  const a = useAvailability(m.requires ?? "identity.whoami");
  const denial = m.requires !== null && a.state === "unavailable" ? describeCause(a.cause, i18n) : undefined;
  const Icon = m.icon;
  const isActive = findModuleByPath(pathname)?.id === m.id;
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
  const link = (
    <AppLink
      to={m.path}
      exact
      aria-label={compact ? label : undefined}
      aria-current={isActive ? "page" : undefined}
      className={clsx(ITEM, compact ? "justify-center" : "px-2", isActive ? "font-medium text-fg" : "text-fg-secondary hover:bg-(--sidebar-item-bg-hover) hover:text-fg")}
    >
      <Icon aria-hidden className={clsx("size-4 shrink-0", isActive ? "text-accent-fg" : "text-fg-tertiary group-hover:text-fg-secondary")} strokeWidth={1.75} />
      {compact ? null : <span className="truncate">{label}</span>}
    </AppLink>
  );
  return <li>{compact ? <Tooltip side="right" content={label}>{link}</Tooltip> : link}</li>;
}
