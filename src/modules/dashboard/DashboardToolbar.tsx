import { ArrowDown, ArrowUp, Check, Clock, Gauge, RefreshCw, RotateCcw, Server, SlidersHorizontal } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/base/DropdownMenu";
import { DASHBOARD_REFRESH_OPTIONS, DASHBOARD_WINDOWS, moveDashboardPanel, resetDashboardPrefs, toggleDashboardPanel, updateDashboardPrefs, type DashboardRefreshSec } from "./layout-prefs";

import type { DashboardData } from "./use-dashboard-data";
import { fmtClock, fmtWindowLabel } from "./format";
import { PANEL_TITLE_KEYS } from "./format";

export interface DashboardToolbarProps {
  online: boolean;
  lastUpdated: number;
  refreshing: boolean;
  onManualRefresh: () => void;
  prefs: DashboardData["prefs"];
  nodeOptions: DashboardData["nodeOptions"];
  effectiveNodeId: string;
  selectedNodeLabel: string;
  hiddenSet: DashboardData["hiddenSet"];
}

/** 顶部紧凑实时控制条：在线指示、节点范围、时间窗、刷新节拍、手动刷新与布局定制 */
export function DashboardToolbar({
  online,
  lastUpdated,
  refreshing,
  onManualRefresh,
  prefs,
  nodeOptions,
  effectiveNodeId,
  selectedNodeLabel,
  hiddenSet,
}: DashboardToolbarProps) {
  const { t } = useI18n();
  const title = t("module.dashboard");
  return (
    <>
      {/* 顶部紧凑实时控制条（模块自持，不套 PageScaffold） */}
      <header
        aria-label={t("dashboard.controls.aria")}
        className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line-subtle bg-(--stage-bg)/85 px-4 py-2.5 backdrop-blur-md"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-md border border-line-subtle bg-inset text-accent-fg">
            <Gauge aria-hidden className="size-4" strokeWidth={1.8} />
          </span>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <h1 className="truncate font-display text-base font-semibold tracking-tight text-fg">{title}</h1>
            <span
              data-live-indicator=""
              className="inline-flex items-center gap-1.5 rounded-full border border-line-subtle bg-surface/70 px-2 py-0.5 text-2xs text-fg-secondary"
            >
              <span
                aria-hidden
                className={clsx(
                  "size-1.5 rounded-full",
                  online ? "bg-state-success animate-node-pulse" : "bg-state-danger",
                )}
              />
              {online ? t("dashboard.live") : t("shell.host.offline")}
              <span className="font-mono text-fg-tertiary">{fmtClock(lastUpdated)}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 节点选择器 */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="secondary"
                icon={<Server aria-hidden className="size-3.5" />}
                aria-label={t("dashboard.nodes.select")}
              >
                <span className="max-w-36 truncate">{selectedNodeLabel}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-52">
              <DropdownMenuLabel>{t("dashboard.nodes.scope")}</DropdownMenuLabel>
              <DropdownMenuItem
                onSelect={() => updateDashboardPrefs({ selectedNodeId: "all" })}
                icon={effectiveNodeId === "all" ? <Check aria-hidden className="size-3.5 text-accent-fg" /> : <span className="size-3.5" />}
              >
                {t("dashboard.nodes.all")}
              </DropdownMenuItem>
              {nodeOptions.length > 0 ? <DropdownMenuSeparator /> : null}
              {nodeOptions.map((node) => (
                <DropdownMenuItem
                  key={node.id}
                  onSelect={() => updateDashboardPrefs({ selectedNodeId: node.id })}
                  icon={
                    effectiveNodeId === node.id ? (
                      <Check aria-hidden className="size-3.5 text-accent-fg" />
                    ) : (
                      <span
                        aria-hidden
                        className={clsx(
                          "size-2 rounded-full",
                          node.status === "online"
                            ? "bg-state-success"
                            : node.status === "offline"
                              ? "bg-state-danger"
                              : "bg-state-warning",
                        )}
                      />
                    )
                  }
                >
                  <span className="truncate">{node.name}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* 时间窗口切换 */}
          <div
            role="group"
            aria-label={t("dashboard.window.label")}
            className="inline-flex rounded-md border border-line-subtle bg-inset p-0.5"
          >
            {DASHBOARD_WINDOWS.map((m) => {
              const active = prefs.windowMinutes === m;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateDashboardPrefs({ windowMinutes: m })}
                  className={clsx(
                    "rounded px-2 py-1 font-mono text-2xs transition-colors duration-fast",
                    active
                      ? "bg-(--card-bg) font-semibold text-fg shadow-(--card-shadow)"
                      : "text-fg-tertiary hover:text-fg",
                  )}
                >
                  {fmtWindowLabel(m)}
                </button>
              );
            })}
          </div>

          {/* 自动刷新节拍 */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="secondary"
                icon={<Clock aria-hidden className="size-3.5" />}
                aria-label={t("dashboard.refresh.cadence")}
              >
                <span className="font-mono text-2xs">
                  {prefs.refreshSec === 0 ? t("dashboard.refresh.off") : `${prefs.refreshSec}s`}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{t("dashboard.refresh.cadence")}</DropdownMenuLabel>
              {DASHBOARD_REFRESH_OPTIONS.map((sec: DashboardRefreshSec) => (
                <DropdownMenuItem
                  key={sec}
                  onSelect={() => updateDashboardPrefs({ refreshSec: sec })}
                  icon={prefs.refreshSec === sec ? <Check aria-hidden className="size-3.5 text-accent-fg" /> : <span className="size-3.5" />}
                >
                  {sec === 0 ? t("dashboard.refresh.off") : t("dashboard.refresh.every", { sec })}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* 手动刷新 */}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void onManualRefresh()}
            aria-label={t("dashboard.refresh.now")}
            icon={<RefreshCw aria-hidden className={clsx("size-3.5", refreshing && "animate-spin")} />}
          >
            <span className="hidden narrow:inline">{t("dashboard.refresh.now")}</span>
          </Button>

          {/* 看板布局定制 */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="secondary"
                icon={<SlidersHorizontal aria-hidden className="size-3.5" />}
                aria-label={t("dashboard.layout.customize")}
              >
                <span className="hidden narrow:inline">{t("dashboard.layout.button")}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel>{t("dashboard.layout.panels")}</DropdownMenuLabel>
              {prefs.panelOrder.map((panelId, idx) => {
                const visible = !hiddenSet.has(panelId);
                return (
                  <div key={panelId} className="flex items-center gap-1 pr-1">
                    <DropdownMenuCheckboxItem
                      checked={visible}
                      onCheckedChange={() => toggleDashboardPanel(panelId)}
                      onSelect={(e) => e.preventDefault()}
                      className="flex-1"
                    >
                      {t(PANEL_TITLE_KEYS[panelId])}
                    </DropdownMenuCheckboxItem>
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={t("dashboard.layout.moveUp", { panel: t(PANEL_TITLE_KEYS[panelId]) })}
                      onClick={() => moveDashboardPanel(panelId, "up")}
                      className="grid size-6 shrink-0 place-items-center rounded text-fg-tertiary transition-colors hover:bg-hover hover:text-fg disabled:opacity-30"
                    >
                      <ArrowUp aria-hidden className="size-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === prefs.panelOrder.length - 1}
                      aria-label={t("dashboard.layout.moveDown", { panel: t(PANEL_TITLE_KEYS[panelId]) })}
                      onClick={() => moveDashboardPanel(panelId, "down")}
                      className="grid size-6 shrink-0 place-items-center rounded text-fg-tertiary transition-colors hover:bg-hover hover:text-fg disabled:opacity-30"
                    >
                      <ArrowDown aria-hidden className="size-3" />
                    </button>
                  </div>
                );
              })}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                icon={<RotateCcw aria-hidden className="size-3.5" />}
                onSelect={() => resetDashboardPrefs()}
              >
                {t("dashboard.layout.reset")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
    </>
  );
}
