import { clsx } from "clsx";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Boxes,
  CircleCheck,
  Clock,
  Crown,
  Globe,
  History,
  RefreshCw,
  Server,
  Star,
  WifiOff,
} from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { toggleFavoriteHost } from "../../node-scope/host-favorites";
import { StatusIndicator } from "../../components/base/StatusIndicator";
import { AppLink, useNavigation } from "../../navigation";
import { HairlineMeter, MetricIcon } from "../../components/visual";
import { OsBadge, RegionBadge } from "../../domain-ui/visual";
import type { HubControlContext } from "./HostCard";
import {
  formatRate,
  formatUptime,
  meterToneForMetric,
  type HostWallItem,
} from "./model";

export interface HostListViewProps {
  readonly items: readonly HostWallItem[];
  readonly hubContext?: HubControlContext;
}

function ListMetricCell({
  percent,
  baseTone,
  online,
}: {
  readonly percent?: number;
  readonly baseTone: "cpu" | "memory" | "disk";
  readonly online: boolean;
}) {
  return (
    <div className="flex w-22 flex-col gap-1">
      <span className="font-mono text-2xs font-medium tabular-nums text-fg">
        {online && percent !== undefined ? `${percent.toFixed(0)}%` : "—"}
      </span>
      <HairlineMeter
        value={online ? percent : undefined}
        tone={meterToneForMetric(percent, baseTone)}
        offline={!online}
        size="xs"
        glow={online}
      />
    </div>
  );
}

/** 高密度主机列表视图：全量补齐统一 lucide-react 表头、状态、能力与操作微图标 */
export function HostListView({ items, hubContext }: HostListViewProps) {
  const { t, locale } = useI18n();
  const { navigate } = useNavigation();
  const mapLocale = locale === "en" ? "en" : "zh";

  return (
    <div
      data-host-list=""
      data-surface="panel" className="ac-host-card overflow-hidden"
    >
      {/* 桌面表头 */}
      <div className="hidden items-center gap-3 border-b border-line-subtle/70 bg-inset/45 px-4 py-2 text-2xs font-medium text-fg-tertiary wide:grid wide:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_96px_96px_96px_minmax(0,1.2fr)_minmax(0,1.2fr)_auto]">
        <span className="inline-flex items-center gap-1.5">
          <Server aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0" />
          <span>{t("nodes.col.name")}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Activity aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0" />
          <span>{t("nodes.col.status")}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <MetricIcon kind="cpu" size="xs" toneClass="text-fg-tertiary" />
          <span>{t("nodes.telemetry.cpu")}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <MetricIcon kind="memory" size="xs" toneClass="text-fg-tertiary" />
          <span>{t("nodes.telemetry.memory")}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <MetricIcon kind="disk" size="xs" toneClass="text-fg-tertiary" />
          <span>{t("nodes.telemetry.disk")}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <MetricIcon kind="network" size="xs" toneClass="text-fg-tertiary" />
          <span>{t("nodes.telemetry.net")}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Boxes aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0" />
          <span>{t("nodes.col.capabilities")}</span>
        </span>
        <span className="text-right">{t("overview.quick")}</span>
      </div>

      <ul className="divide-y divide-line-subtle/50">
        {items.map((item) => {
          const { node, telemetry, online, meta } = item;
          const isJoining = !online && item.status === "joining";
          const ctx = item.isLocal ? hubContext : undefined;
          return (
            <li
              key={item.id}
              data-host-row={item.id}
              onClick={(e) => {
                const target = e.target as HTMLElement | null;
                if (target?.closest("a, button")) return;
                void navigate({ to: "/hosts/$hostId", params: { hostId: item.id } });
              }}
              className={clsx(
                "group grid cursor-pointer grid-cols-1 items-center gap-3 px-4 py-3 transition-colors duration-fast hover:bg-hover/80 wide:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_96px_96px_96px_minmax(0,1.2fr)_minmax(0,1.2fr)_auto]",
                !online && "opacity-70 hover:opacity-95",
              )}
            >
              {/* 主机名 + OS + 地区 + 收藏 */}
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  aria-label={t(item.isFavorite ? "shell.host.unfavorite" : "shell.host.favorite")}
                  aria-pressed={item.isFavorite}
                  onClick={() => toggleFavoriteHost(item.id)}
                  className={clsx(
                    "inline-flex size-6 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
                    item.isFavorite
                      ? "text-state-warning"
                      : "text-fg-tertiary hover:text-fg",
                  )}
                >
                  <Star strokeWidth={1.75} className={clsx("size-3.5", item.isFavorite && "fill-current")} />
                </button>

                <AppLink
                  to="/hosts/$hostId"
                  params={{ hostId: item.id }}
                  className="flex min-w-0 flex-1 flex-col gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-fg transition-colors group-hover:text-accent-fg">
                      {item.name}
                    </span>
                    {item.isHub ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-accent-soft px-1.5 py-0.5 text-2xs font-medium text-accent-fg">
                        <Crown aria-hidden strokeWidth={1.75} className="size-3" />
                        <span>Hub</span>
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <OsBadge os={meta.os} showArch />
                    {meta.region ? <RegionBadge region={meta.region} locale={mapLocale} /> : null}
                  </div>
                </AppLink>
              </div>

              {/* 状态与运行时长 */}
              <div className="flex items-center gap-1.5 text-xs">
                {online || isJoining ? (
                  <StatusIndicator state={online ? "online" : "joining"} size="card" className="-mx-1" />
                ) : (
                  <WifiOff aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0 text-fg-tertiary" />
                )}
                <span className={clsx("font-medium", online ? "text-state-success" : "text-fg-tertiary")}>
                  {online
                    ? t("shell.host.online")
                    : isJoining
                      ? t("nodes.status.joining")
                      : t("shell.host.offline")}
                </span>
                {online && telemetry?.uptime_sec !== undefined && telemetry.uptime_sec > 0 ? (
                  <span className="inline-flex items-center gap-1 font-mono text-2xs tabular-nums text-fg-tertiary">
                    <Clock aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
                    <span>{formatUptime(telemetry.uptime_sec)}</span>
                  </span>
                ) : null}
              </div>

              {/* CPU / 内存 / 磁盘 极细条 */}
              <div className="flex items-center gap-4 wide:contents">
                <ListMetricCell percent={item.cpuPercent} baseTone="cpu" online={online} />
                <ListMetricCell percent={item.memPercent} baseTone="memory" online={online} />
                <ListMetricCell percent={item.diskPercent} baseTone="disk" online={online} />
              </div>

              {/* 网络流速 */}
              <div className="flex flex-col font-mono text-2xs tabular-nums">
                <span className="inline-flex items-center gap-1 text-fg-secondary">
                  <ArrowDown aria-hidden strokeWidth={1.75} className="size-3 shrink-0 text-state-success" />
                  <span>{online && telemetry?.net_rx_bps !== undefined ? formatRate(telemetry.net_rx_bps) : "—"}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-fg-secondary">
                  <ArrowUp aria-hidden strokeWidth={1.75} className="size-3 shrink-0 text-accent-fg" />
                  <span>{online && telemetry?.net_tx_bps !== undefined ? formatRate(telemetry.net_tx_bps) : "—"}</span>
                </span>
              </div>

              {/* 控制面上下文 */}
              <div className="flex flex-wrap items-center gap-1.5 text-2xs">
                {ctx ? (
                  <>
                    <span className="inline-flex items-center gap-1 text-fg-secondary">
                      <Boxes aria-hidden strokeWidth={1.75} className="size-3 shrink-0 text-fg-tertiary" />
                      <span>
                        {t("overview.wall.hubServices", {
                          running: ctx.servicesRunning,
                          total: ctx.servicesTotal,
                        })}
                      </span>
                    </span>
                    {ctx.servicesFailed > 0 ? (
                      <span className="rounded-full bg-state-danger/12 px-1.5 py-0.5 font-medium text-state-danger">
                        {t("overview.strip.failedCount", { n: ctx.servicesFailed })}
                      </span>
                    ) : null}
                  </>
                ) : node.inventoryStale || node.hostCapabilitiesStale ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-state-warning/12 px-1.5 py-0.5 font-medium text-state-warning">
                    <History aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
                    <span>{t("nodes.inventory.stale")}</span>
                  </span>
                ) : node.pendingGeneration > node.appliedGeneration ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-state-warning/12 px-1.5 py-0.5 font-medium text-state-warning">
                    <RefreshCw aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
                    <span>{t("overview.wall.syncPending", { n: node.pendingGeneration })}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums text-fg-tertiary">
                    <CircleCheck aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
                    <span>{t("overview.wall.genSynced", { n: node.appliedGeneration })}</span>
                  </span>
                )}
              </div>

              {/* 快捷操作 */}
              <div className="flex shrink-0 items-center justify-end gap-1">
                <AppLink
                  to="/hosts/$hostId/services"
                  params={{ hostId: item.id }}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-2xs font-medium text-fg-secondary transition-colors hover:bg-hover hover:text-fg"
                >
                  <Boxes aria-hidden strokeWidth={1.75} className="size-3 shrink-0 text-fg-tertiary" />
                  <span>{t("nav.host.services")}</span>
                </AppLink>
                <AppLink
                  to="/hosts/$hostId/sites"
                  params={{ hostId: item.id }}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-2xs font-medium text-fg-secondary transition-colors hover:bg-hover hover:text-fg"
                >
                  <Globe aria-hidden strokeWidth={1.75} className="size-3 shrink-0 text-fg-tertiary" />
                  <span>{t("nav.host.sites")}</span>
                </AppLink>
                <ArrowUpRight
                  aria-hidden
                  strokeWidth={1.75}
                  className="size-3.5 text-fg-tertiary transition-transform duration-fast group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent-fg"
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
