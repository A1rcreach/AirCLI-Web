import { clsx } from "clsx";
import * as m from "motion/react-m";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Boxes,
  Clock,
  Crown,
  Gauge,
  Globe,
  History,
  Hourglass,
  Star,
  WifiOff,
} from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { SPRING_SNAPPY } from "../../motion";
import { SharedSurface } from "../../primitive/shared-element";
import { StatusIndicator, type StatusState } from "../../primitive/status";
import { sharedId } from "../../primitive/shared-id";
import { toggleFavoriteHost } from "../../primitive/host-favorites";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys, useAppClient } from "../../api";
import { useSources } from "../../app/sources-context";
import { useIntentPrefetch } from "../../primitive/perf";
import { AppLink, useRoutePreload } from "../../routing";
import {
  HairlineMeter,
  MetricIcon,
  OsBadge,
  RegionBadge,
} from "../../components/visual";
import {
  formatBytes,
  formatRate,
  formatUptime,
  meterToneForMetric,
  pct,
  type HostWallItem,
} from "./model";

export interface HubControlContext {
  readonly servicesRunning: number;
  readonly servicesTotal: number;
  readonly servicesFailed: number;
  readonly sitesTotal: number;
}

export interface HostCardProps {
  readonly item: HostWallItem;
  readonly hubContext?: HubControlContext;
}

function FavoriteButton({ item }: { readonly item: HostWallItem }) {
  const { t } = useI18n();
  return (
    <m.button
      type="button"
      whileTap={{ scale: 0.88 }}
      transition={SPRING_SNAPPY}
      aria-label={t(item.isFavorite ? "shell.host.unfavorite" : "shell.host.favorite")}
      aria-pressed={item.isFavorite}
      onClick={() => toggleFavoriteHost(item.id)}
      className={clsx(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-transparent transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        item.isFavorite
          ? "bg-state-warning/12 text-state-warning hover:bg-state-warning/20"
          : "text-fg-tertiary hover:bg-hover hover:text-fg",
      )}
    >
      <Star strokeWidth={1.75} className={clsx("size-3.5", item.isFavorite && "fill-current")} />
    </m.button>
  );
}

interface MetricCellProps {
  readonly kind: "cpu" | "memory" | "disk";
  readonly label: string;
  readonly detail?: string;
  readonly value: string;
  readonly percent?: number;
  readonly tone: ReturnType<typeof meterToneForMetric>;
  readonly online: boolean;
}

/** 2×2 网格中的单格：微图标 + 标签 + 等宽数值 + 2.5px HairlineMeter（在线且有真实比例时流光与尾部呼吸星点） */
function MetricCell({ kind, label, detail, value, percent, tone, online }: MetricCellProps) {
  const live = online && percent !== undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1" data-metric-cell={label}>
      <div className="flex items-center justify-between gap-1.5 text-2xs">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-fg-secondary">
          <MetricIcon kind={kind} size="xs" toneClass="text-fg-tertiary" />
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-fg">{value}</span>
      </div>
      <HairlineMeter value={live ? percent : undefined} tone={tone} offline={!live} size="xs" glow={live} />
      <span className="truncate font-mono text-2xs tabular-nums text-fg-tertiary">{detail ?? " "}</span>
    </div>
  );
}

/**
 * v16 齐整等宽四段式主机卡（在线 Hub / 在线 Edge / 离线 / 待接入结构与高度完全一致）：
 * ① 卡头（StatusIndicator 状态指示 + 主机名 + Hub Crown 琥珀金微标 + 收藏 Star）
 * ② 身份行（OS 微标 + 地区 + 架构 + 运行时长 Clock / 离线 WifiOff / 待接入 Hourglass）
 * ③ 指标区（2×2 微型进度条：CPU / 内存 / 磁盘 / 交换区，统一 MetricIcon + 标签 + 等宽数值 + 2.5px HairlineMeter）
 * ④ 底栏（网络 ArrowDown / ArrowUp + 负载 Gauge + 快捷进入 ArrowUpRight）
 */
export function HostCard({ item, hubContext }: HostCardProps) {
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const client = useAppClient();
  const nodesSource = useSources().nodes;
  const preloadRoute = useRoutePreload();
  const mapLocale = locale === "en" ? "en" : "zh";
  const { node, telemetry, meta, online } = item;

  const isJoining = !online && item.status === "joining";
  const statusState: StatusState = online
    ? item.needsAttention
      ? "warning"
      : "online"
    : isJoining
      ? "joining"
      : item.status === "revoked"
        ? "critical"
        : "offline";
  const statusText = online
    ? telemetry && telemetry.uptime_sec > 0
      ? formatUptime(telemetry.uptime_sec)
      : t("overview.wall.online")
    : isJoining
      ? t("nodes.status.joining")
      : t("shell.host.offline");

  const memDetail =
    online && telemetry
      ? `${formatBytes(telemetry.mem_used_bytes)} / ${formatBytes(telemetry.mem_total_bytes)}`
      : undefined;
  const swapPercent =
    online && telemetry && telemetry.swap_total_bytes > 0
      ? pct(telemetry.swap_used_bytes, telemetry.swap_total_bytes)
      : undefined;
  const swapDetail =
    swapPercent !== undefined && telemetry
      ? `${formatBytes(telemetry.swap_used_bytes)} / ${formatBytes(telemetry.swap_total_bytes)}`
      : undefined;
  const prefetchProps = useIntentPrefetch({
    key: `host:${item.id}`,
    prefetch: () => {
      void preloadRoute({ to: "/hosts/$hostId", params: { hostId: item.id } });
      void queryClient.prefetchQuery({
        queryKey: queryKeys.hub.nodes.detail(item.id),
        queryFn: ({ signal }) => nodesSource.show(item.id, signal),
        staleTime: 15_000,
      });
      if (online) {
        void queryClient.prefetchQuery({
          queryKey: queryKeys.hub.nodes.telemetrySeries(item.id, 15),
          queryFn: () => client.call("node.telemetry.series", { node_id: item.id }),
          staleTime: 15_000,
        });
      }
    },
  });

  const diskDetail =
    online && telemetry
      ? `${formatBytes(telemetry.disk_used_bytes)} / ${formatBytes(telemetry.disk_total_bytes)}`
      : undefined;

  return (
    <SharedSurface id={sharedId("host", item.id, "surface")}>
      <article
        {...prefetchProps}
        data-host-card={item.id}
        data-host-online={online ? "true" : "false"}
        className={clsx(
          "ac-host-card group flex h-full flex-col justify-between gap-3 p-4",
          !online && "opacity-70 hover:opacity-90",
        )}
      >
        {item.needsAttention && online ? <span aria-hidden className="ac-card-alert-hairline" /> : null}

        {/* ① 卡头：状态点 + 主机名 + Hub 徽章 + 收藏 */}
        <div className="flex items-start justify-between gap-2">
          <AppLink
            to="/hosts/$hostId"
            params={{ hostId: item.id }}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <StatusIndicator state={statusState} size="card" />
            <span className="truncate text-sm font-semibold tracking-tight text-fg transition-colors group-hover:text-accent-fg">
              {item.name}
            </span>
            {item.isHub ? (
              <span data-hub-crown="" className="ac-hub-crown inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-2xs font-medium">
                <Crown aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
                <span>Hub</span>
              </span>
            ) : null}
          </AppLink>

          <FavoriteButton item={item} />
        </div>

        {/* ② 身份行：OS + 架构 + 地区 + 运行时长/离线状态 */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <OsBadge os={meta.os} showArch />
            {meta.region ? <RegionBadge region={meta.region} locale={mapLocale} /> : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {node.inventoryStale ? (
              <span
                title={t("nodes.inventory.stale")}
                className="inline-flex items-center gap-1 rounded-full bg-state-warning/12 px-2 py-0.5 text-2xs font-medium text-state-warning"
              >
                <History aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
                <span>{t("nodes.inventory.stale")}</span>
              </span>
            ) : null}

            <span
              className={clsx(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-2xs tabular-nums",
                online
                  ? "bg-state-success/10 text-state-success"
                  : "bg-inset/70 text-fg-tertiary",
              )}
            >
              {online ? (
                <Clock aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
              ) : isJoining ? (
                <Hourglass aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
              ) : (
                <WifiOff aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
              )}
              <span>{statusText}</span>
            </span>
          </div>
        </div>

        {/* ③ 指标区：2×2 紧凑微型进度条（CPU / 内存 / 磁盘 / 交换区），仅消费真实遥测样本 */}
        <AppLink
          to="/hosts/$hostId"
          params={{ hostId: item.id }}
          className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <MetricCell
            kind="cpu"
            label={t("nodes.telemetry.cpu")}
            value={online && item.cpuPercent !== undefined ? `${item.cpuPercent.toFixed(1)}%` : "—"}
            percent={online ? item.cpuPercent : undefined}
            tone={meterToneForMetric(item.cpuPercent, "cpu")}
            online={online}
          />
          <MetricCell
            kind="memory"
            label={t("nodes.telemetry.memory")}
            detail={memDetail}
            value={online && item.memPercent !== undefined ? `${item.memPercent.toFixed(1)}%` : "—"}
            percent={online ? item.memPercent : undefined}
            tone={meterToneForMetric(item.memPercent, "memory")}
            online={online}
          />
          <MetricCell
            kind="disk"
            label={t("nodes.telemetry.disk")}
            detail={diskDetail}
            value={online && item.diskPercent !== undefined ? `${item.diskPercent.toFixed(1)}%` : "—"}
            percent={online ? item.diskPercent : undefined}
            tone={meterToneForMetric(item.diskPercent, "disk")}
            online={online}
          />
          {/* 第 4 格：交换区（swap 已用 / 总量，真实比例）；未启用 swap 或无样本时诚实显示 — 静止态 */}
          <MetricCell
            kind="memory"
            label={t("nodes.spec.swap")}
            detail={swapDetail}
            value={swapPercent !== undefined ? `${swapPercent.toFixed(1)}%` : "—"}
            percent={swapPercent}
            tone={meterToneForMetric(swapPercent, "memory")}
            online={online}
          />
        </AppLink>

        {/* ④ 底栏：网络上下行 + 负载 / Hub 服务数 + 快捷进入箭头 */}
        <AppLink
          to="/hosts/$hostId"
          params={{ hostId: item.id }}
          className="flex items-center justify-between gap-2 border-t border-line-subtle/50 pt-2.5 font-mono text-2xs tabular-nums text-fg-tertiary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <div className="flex min-w-0 items-center gap-1.5" data-host-network="">
            <span className="ac-net-capsule inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-fg-secondary">
              <ArrowDown aria-hidden strokeWidth={1.75} className={clsx("size-3 shrink-0", online && telemetry ? "text-state-success" : "text-fg-tertiary")} />
              <span>{online && telemetry ? formatRate(telemetry.net_rx_bps) : "—"}</span>
            </span>
            <span className="ac-net-capsule inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-fg-secondary">
              <ArrowUp aria-hidden strokeWidth={1.75} className={clsx("size-3 shrink-0", online && telemetry ? "text-accent-fg" : "text-fg-tertiary")} />
              <span>{online && telemetry ? formatRate(telemetry.net_tx_bps) : "—"}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {hubContext && online ? (
              <span className="inline-flex items-center gap-2 text-fg-tertiary">
                <span className="inline-flex items-center gap-1">
                  <Boxes aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
                  <span>
                    {t("overview.wall.hubServices", {
                      running: hubContext.servicesRunning,
                      total: hubContext.servicesTotal,
                    })}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Globe aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
                  <span>{t("overview.wall.hubSites", { n: hubContext.sitesTotal })}</span>
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-fg-tertiary">
                <Gauge aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
                <span>{online && telemetry ? telemetry.load1.toFixed(2) : "—"}</span>
              </span>
            )}
            <ArrowUpRight
              aria-hidden
              strokeWidth={1.75}
              className="size-3.5 shrink-0 text-fg-tertiary transition-transform duration-fast group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent-fg"
            />
          </div>
        </AppLink>
      </article>
    </SharedSurface>
  );
}
