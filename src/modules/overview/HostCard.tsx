import { useEffect, useRef } from "react";
import { clsx } from "clsx";
import * as m from "motion/react-m";
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Crown,
  History,
  Hourglass,
  Star,
  WifiOff,
} from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { SPRING_SNAPPY } from "../../runtime/motion";
import { SharedSurface } from "../../runtime/shared-element";
import { HostPresenceIndicator, type HostPresenceState } from "../../components/base/HostPresenceIndicator";
import { NavigationCue } from "../../components/base/NavigationCue";
import { sharedId } from "../../primitive/shared-id";
import { observeOffscreenPause } from "../../primitive/offscreen-pause";
import { toggleFavoriteHost } from "../../node-scope/host-favorites";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys, useAppClient } from "../../api";
import { usePrefetchNodeDetail } from "../fleet/public";
import { useIntentPrefetch } from "../../runtime/perf";
import { AppLink, useRoutePreload } from "../../navigation";
import { HairlineMeter, MetricIcon } from "../../components/visual";
import { OsBadge, RegionBadge } from "../../domain-ui/visual";
import {
  formatBytes,
  formatRate,
  formatUptime,
  meterToneForMetric,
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
  readonly detailTitle?: string;
  readonly value: string;
  readonly percent?: number;
  readonly hideMeter?: boolean;
  readonly tone: ReturnType<typeof meterToneForMetric>;
  readonly online: boolean;
}

/** 2×2 网格中的单格：微图标 + 标签 + 等宽数值 + 2.5px HairlineMeter（在线且有真实比例时流光与尾部呼吸星点） */
function MetricCell({ kind, label, detail, value, percent, hideMeter, tone, online }: MetricCellProps) {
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
      {hideMeter ? null : <HairlineMeter value={live ? percent : undefined} tone={tone} offline={!live} size="xs" glow={live} />}
      <span className="truncate font-mono text-2xs tabular-nums text-fg-tertiary">{detail ?? " "}</span>
    </div>
  );
}

/**
 * 齐整等高四段式主机卡（单机 / Hub / Edge / Spoke / 离线结构与高度完全一致）：
 * ① 卡头（StatusIndicator + 真实主机名 + 地区徽章 + 仅 Hub 显示的皇冠标 + 收藏星标）
 * ② 身份行（真实 OS 发行版图标/版本/架构 + 可选 Spoke 徽标 + 右对齐运行时长/离线态）
 * ③ 指标区（2×2 极细进度条：CPU 含 load1 / 内存 / 磁盘 / 交换区）
 * ④ 底栏（实时上下行速率 ↓/↑ + 累计流量 Σ + 快捷进入箭头）
 */
export function HostCard({ item }: HostCardProps) {
  const { t, locale } = useI18n();
  const cardRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = cardRef.current;
    return el ? observeOffscreenPause(el) : undefined;
  }, []);
  const queryClient = useQueryClient();
  const client = useAppClient();
  const prefetchNodeDetail = usePrefetchNodeDetail();
  const preloadRoute = useRoutePreload();
  const mapLocale = locale === "en" ? "en" : "zh";
  const { node, telemetry, meta, online } = item;

  const isJoining = !online && item.status === "joining";
  const statusState: HostPresenceState = online
    ? item.needsAttention
      ? "warning"
      : "online"
    : isJoining
      ? "joining"
      : item.status === "revoked"
        ? "critical"
        : "offline";
  const statusText = online
    ? telemetry?.uptime_sec !== undefined && telemetry.uptime_sec > 0
      ? formatUptime(telemetry.uptime_sec)
      : t("overview.wall.online")
    : isJoining
      ? t("nodes.status.joining")
      : t("shell.host.offline");

  const cpuDetail =
    online && telemetry?.cpu_iowait_pct !== undefined
      ? "iowait " + telemetry.cpu_iowait_pct.toFixed(1) + "%"
      : undefined;
  const logicalCores = telemetry?.static?.logical_cores;
  const hasLoad = online && telemetry?.load1 !== undefined;
  const loadValue = hasLoad && telemetry?.load1 !== undefined ? telemetry.load1.toFixed(2) : "—";
  const loadDetail =
    hasLoad && logicalCores && logicalCores > 0
      ? logicalCores + "c · " + Math.round(item.loadPercent ?? 0) + "%"
      : hasLoad && telemetry?.load5 !== undefined
        ? "5m " + telemetry.load5.toFixed(2)
        : undefined;
  const memDetail =
    online && telemetry?.mem_used_bytes !== undefined && telemetry?.mem_total_bytes !== undefined
      ? formatBytes(telemetry.mem_used_bytes) + " / " + formatBytes(telemetry.mem_total_bytes)
      : undefined;
  const diskMount = telemetry?.disk_mount;
  const diskDetail =
    online && telemetry?.disk_used_bytes !== undefined && telemetry?.disk_total_bytes !== undefined
      ? (diskMount ? diskMount + " · " : "") + formatBytes(telemetry.disk_used_bytes) + " / " + formatBytes(telemetry.disk_total_bytes)
      : undefined;
  const totalTrafficBytes =
    online && telemetry?.net_rx_total_bytes !== undefined && telemetry?.net_tx_total_bytes !== undefined
      ? telemetry.net_rx_total_bytes + telemetry.net_tx_total_bytes
      : undefined;

  const prefetchProps = useIntentPrefetch({
    key: `host:${item.id}`,
    prefetch: () => {
      void preloadRoute({ to: "/hosts/$hostId", params: { hostId: item.id } });
      prefetchNodeDetail(item.id);
      if (online) {
        void queryClient.prefetchQuery({
          queryKey: queryKeys.hub.fleet.telemetrySeries(item.id, 15),
          queryFn: () => client.call("node.telemetry.series", { node_id: item.id }),
          staleTime: 15_000,
        });
      }
    },
  });

  return (
    <SharedSurface id={sharedId("host", item.id, "surface")}>
      <article
        ref={cardRef}
        {...prefetchProps}
        data-surface="panel"
        data-host-card={item.id}
        data-host-online={online ? "true" : "false"}
        className={clsx(
          "ac-host-card group flex h-full flex-col justify-between gap-3 p-4",
          !online && "opacity-70 hover:opacity-90",
        )}
      >
        {item.needsAttention && online ? <span aria-hidden className="ac-card-alert-hairline" /> : null}

        {/* ① 卡头：状态点 + 真实主机名 + 地区徽章 + Hub 皇冠（仅 Hub）+ 收藏 */}
        <div className="flex items-start justify-between gap-2">
          <AppLink
            to="/hosts/$hostId"
            params={{ hostId: item.id }}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <HostPresenceIndicator state={statusState} size="md" />
            <span className="truncate text-sm font-semibold tracking-tight text-fg transition-colors group-hover:text-accent-fg">
              {item.name}
            </span>
            {meta.region ? (
              <RegionBadge region={meta.region} locale={mapLocale} className="shrink-0" />
            ) : null}
            {item.isHub ? (
              <span data-hub-crown="" className="ac-hub-crown inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-2xs font-medium">
                <Crown aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
                <span>Hub</span>
              </span>
            ) : null}
          </AppLink>

          <FavoriteButton item={item} />
        </div>

        {/* ② 身份行：真实 OS 发行版/版本/架构 + Spoke 角色徽标 + 运行时长/离线状态 */}
        <div className="flex min-h-5.5 flex-wrap items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <OsBadge os={meta.os} showArch />
            {item.isSpoke ? (
              <span
                data-spoke-badge=""
                className="inline-flex shrink-0 items-center rounded-full border border-line-subtle bg-inset/65 px-2 py-0.5 text-2xs font-medium text-fg-secondary"
              >
                {t("nodes.role.spoke")}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {node.inventoryStale || node.hostCapabilitiesStale ? (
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

        {/* ③ 指标区：2×2 紧凑微型进度条（CPU 含 load1 / 内存 / 磁盘 / 交换区），仅消费真实遥测样本 */}
        <AppLink
          to="/hosts/$hostId"
          params={{ hostId: item.id }}
          className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-lg py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <MetricCell
            kind="cpu"
            label={t("nodes.telemetry.cpu")}
            detail={cpuDetail}
            value={online && item.cpuPercent !== undefined ? `${item.cpuPercent.toFixed(1)}%` : "—"}
            percent={online ? item.cpuPercent : undefined}
            tone={meterToneForMetric(item.cpuPercent, "cpu")}
            online={online}
          />
          <MetricCell
            kind="cpu"
            label={t("nodes.spec.load")}
            detail={loadDetail}
            value={loadValue}
            percent={online ? item.loadPercent : undefined}
            hideMeter={hasLoad && !(logicalCores && logicalCores > 0)}
            tone={meterToneForMetric(item.loadPercent, "cpu")}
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
            detailTitle={diskMount}
            value={online && item.diskPercent !== undefined ? `${item.diskPercent.toFixed(1)}%` : "—"}
            percent={online ? item.diskPercent : undefined}
            tone={meterToneForMetric(item.diskPercent, "disk")}
            online={online}
          />
        </AppLink>

        {/* ④ 底栏：实时速率 ↓/↑ + 累计流量 Σ + 快捷进入箭头 */}
        <AppLink
          to="/hosts/$hostId"
          params={{ hostId: item.id }}
          className="flex items-center justify-between gap-2 border-t border-line-subtle/50 pt-2.5 font-mono text-2xs tabular-nums text-fg-tertiary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <div className="flex min-w-0 items-center gap-1.5" data-host-network="">
            <span className="ac-net-capsule inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-fg-secondary">
              <ArrowDown aria-hidden strokeWidth={1.75} className={clsx("size-3 shrink-0", online && telemetry?.net_rx_bps !== undefined ? "text-state-success" : "text-fg-tertiary")} />
              <span>{online && telemetry?.net_rx_bps !== undefined ? formatRate(telemetry.net_rx_bps) : "—"}</span>
            </span>
            <span className="ac-net-capsule inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-fg-secondary">
              <ArrowUp aria-hidden strokeWidth={1.75} className={clsx("size-3 shrink-0", online && telemetry?.net_tx_bps !== undefined ? "text-accent-fg" : "text-fg-tertiary")} />
              <span>{online && telemetry?.net_tx_bps !== undefined ? formatRate(telemetry.net_tx_bps) : "—"}</span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              data-host-traffic-total=""
              className="truncate text-fg-tertiary"
              title={totalTrafficBytes !== undefined ? formatBytes(totalTrafficBytes) : undefined}
            >
              {totalTrafficBytes !== undefined ? `Σ ${formatBytes(totalTrafficBytes)}` : "—"}
            </span>
            <NavigationCue kind="drill" className="text-fg-tertiary group-hover:text-accent-fg" />
          </div>
        </AppLink>
      </article>
    </SharedSurface>
  );
}
