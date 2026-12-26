import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bell,
  ChevronDown,
  ChevronUp,
  Cpu,
  Gauge,
  Globe,
  Layers,
  MapPin,
  MemoryStick,
  Server,
  ShieldCheck,
} from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { useHydrationReady } from "../../runtime/perf";
import { StatusIndicator } from "../../components/base/StatusIndicator";
import { NavigationCue } from "../../components/base/NavigationCue";
import { AppLink } from "../../navigation";
import { HairlineMeter, MetricFlow } from "../../components/visual";
import { WorldTopologyMap, type WorldHostHealth, type WorldMapHost } from "../../domain-ui/visual";
import { formatBytes, formatRateParts, type HostWallItem } from "./model";
import { setOverviewMapMode, useOverviewMapMode } from "./prefs";

export interface OverviewBentoHeroProps {
  readonly items: readonly HostWallItem[];
  readonly onlineHosts: number;
  readonly totalHosts: number;
  readonly servicesRunning: number;
  readonly servicesTotal: number;
  readonly servicesFailed: number;
  readonly certsTotal: number;
  readonly certsExpiring: number;
  readonly certsExpired: number;
  readonly alertCount: number;
  readonly totalRxBps: number;
  readonly totalTxBps: number;
  readonly totalTrafficBytes: number;
  readonly selectedRegion: string | null;
  readonly onSelectRegion: (regionKey: string | null) => void;
  readonly onSelectHost: (hostId: string) => void;
  readonly onFocusOnline?: () => void;
  readonly onFocusAlerts?: () => void;
  readonly onOpenServices?: () => void;
  readonly onOpenCerts?: () => void;
}

/**
 * v16 首页首屏骨架（Sentinel 一页一事、克制留白、四级海拔分层）：
 * - L3 顶部紧凑全局脉搏条（.ac-elevated-strip）：5 组核心指标全部配齐统一 lucide-react 语义小图标；
 * - L1 轻盈可折叠聚焦星图（.ac-map-stage）：高度克制（212px），不挤占主机墙首屏，支持点击地区联动筛选与直达主机。
 */
export function OverviewBentoHero({
  items,
  onlineHosts,
  totalHosts,
  servicesRunning,
  servicesTotal,
  servicesFailed,
  certsTotal,
  certsExpiring,
  certsExpired,
  alertCount,
  totalRxBps,
  totalTxBps,
  totalTrafficBytes,
  selectedRegion,
  onSelectRegion,
  onSelectHost,
  onFocusOnline,
  onFocusAlerts,
  onOpenServices,
  onOpenCerts,
}: OverviewBentoHeroProps) {
  const { t, locale } = useI18n();
  const mapLocale = locale === "en" ? "en" : "zh";
  const [mapOpen, setMapOpen] = useState(true);
  const mapHydrated = useHydrationReady(2);
  const mapMode = useOverviewMapMode();

  const { mapHosts, activeRegionCount, avgCpu, avgMem } = useMemo(() => {
    const regionKeys = new Set<string>();
    const list: WorldMapHost[] = [];
    let cpuSum = 0;
    let cpuCount = 0;
    let memSum = 0;
    let memCount = 0;

    for (const item of items) {
      if (item.meta.region) regionKeys.add(item.meta.region.key);
      if (item.online && item.cpuPercent !== undefined) {
        cpuSum += item.cpuPercent;
        cpuCount += 1;
      }
      if (item.online && item.memPercent !== undefined) {
        memSum += item.memPercent;
        memCount += 1;
      }
      const health: WorldHostHealth = !item.online
        ? "offline"
        : item.needsAttention || item.isHighLoad
          ? "warning"
          : "online";
      list.push({
        id: item.id,
        name: item.name,
        online: item.online,
        health,
        isHub: item.meta.role === "hub",
        region: item.node.labels.region,
        country: item.node.labels.country,
        labels: item.node.labels,
        cpuPercent: item.cpuPercent,
      });
    }
    return {
      mapHosts: list,
      activeRegionCount: regionKeys.size,
      avgCpu: cpuCount > 0 ? cpuSum / cpuCount : undefined,
      avgMem: memCount > 0 ? memSum / memCount : undefined,
    };
  }, [items]);

  const rxParts = formatRateParts(totalRxBps);
  const txParts = formatRateParts(totalTxBps);
  const rxNum = Number(rxParts.value);
  const txNum = Number(txParts.value);
  const rxDecimals = rxParts.value.includes(".") ? rxParts.value.split(".")[1]?.length ?? 0 : 0;
  const txDecimals = txParts.value.includes(".") ? txParts.value.split(".")[1]?.length ?? 0 : 0;
  const hostsPct = totalHosts > 0 ? (onlineHosts / totalHosts) * 100 : 0;

  const certSubtext =
    certsExpired > 0
      ? t("overview.strip.certExpired", { n: certsExpired })
      : certsExpiring > 0
        ? t("overview.strip.certExpiring", { n: certsExpiring })
        : t("overview.strip.certHealthy");

  return (
    <section aria-label={t("overview.strip.aria")} className="flex flex-col gap-3.5">
      {/* L3：顶部紧凑全局脉搏条 */}
      <div
        data-cinematic-item=""
        data-part="overview-pulse-strip"
        data-surface="elevated" className="ac-elevated-strip grid min-h-[4.75rem] grid-cols-1 divide-y divide-line-subtle/60 px-3 py-2.5 narrow:grid-cols-2 narrow:divide-y-0 compact:min-h-[3.25rem] compact:grid-cols-[minmax(0,1.2fr)_minmax(0,1.35fr)_minmax(0,0.9fr)_minmax(0,1.15fr)_auto] compact:items-center compact:divide-x compact:divide-line-subtle/50 compact:px-1.5 compact:py-2"
      >
        {/* 1. 在线主机 + 点亮地区 */}
        <div className="flex flex-col gap-1.5 py-1.5 compact:px-3.5 compact:py-0.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onFocusOnline}
              className="group/btn inline-flex items-center gap-1.5 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Server aria-hidden strokeWidth={1.75} className="size-4 shrink-0 text-fg-tertiary transition-colors group-hover/btn:text-accent-fg" />
              <span className="text-xs font-medium text-fg-secondary transition-colors group-hover/btn:text-fg">
                {t("overview.strip.hosts")}
              </span>
              <StatusIndicator state={onlineHosts > 0 ? "online" : "offline"} size="kpi" className="-mx-1" />
            </button>
            <span className="inline-flex items-center gap-1 rounded-full bg-inset/65 px-2 py-0.5 text-2xs font-medium text-fg-secondary">
              <MapPin aria-hidden strokeWidth={1.75} className="size-3 shrink-0 text-fg-tertiary" />
              <span>
                {activeRegionCount > 0
                  ? t("overview.bento.regionsLit", { n: activeRegionCount })
                  : t("overview.bento.regionsNone")}
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={onFocusOnline}
            className="flex items-baseline justify-between gap-2 text-left focus-visible:outline-none"
          >
            <div className="flex items-baseline gap-1.5">
              <MetricFlow
                value={onlineHosts}
                className="font-mono text-2xl font-semibold leading-none tracking-tight text-fg"
              />
              <span className="font-mono text-xs tabular-nums text-fg-tertiary">/ {totalHosts}</span>
            </div>
            <MetricFlow
              value={Math.round(hostsPct)}
              suffix="%"
              className="font-mono text-2xs text-fg-tertiary"
            />
          </button>

          <HairlineMeter
            value={hostsPct}
            tone={onlineHosts === totalHosts && totalHosts > 0 ? "success" : "accent"}
            offline={onlineHosts === 0}
            size="xs"
          />
        </div>

        {/* 2. 实时聚合吞吐（下行 / 上行 / 累计） */}
        <div className="flex flex-col justify-between gap-1.5 py-2 compact:px-3.5 compact:py-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
              <ArrowUpDown aria-hidden strokeWidth={1.75} className="size-4 shrink-0 text-fg-tertiary" />
              <span>{t("overview.bento.trafficTitle")}</span>
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-2xs tabular-nums text-fg-tertiary">
              <span>{t("overview.bento.totalTraffic", { total: formatBytes(totalTrafficBytes) })}</span>
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex min-w-0 flex-col">
              <span className="inline-flex items-center gap-1 text-2xs text-fg-tertiary">
                <ArrowDown aria-hidden strokeWidth={1.75} className="size-3 shrink-0 text-state-success" />
                <span>{t("overview.bento.download")}</span>
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums text-fg">
                <MetricFlow value={Number.isFinite(rxNum) ? rxNum : undefined} decimals={rxDecimals} fallback="0" />
                <span className="ml-1 text-2xs font-normal text-fg-tertiary">{rxParts.unit}</span>
              </span>
            </div>

            <span aria-hidden className="h-6 w-px bg-line-subtle/60" />

            <div className="flex min-w-0 flex-col">
              <span className="inline-flex items-center gap-1 text-2xs text-fg-tertiary">
                <ArrowUp aria-hidden strokeWidth={1.75} className="size-3 shrink-0 text-accent-fg" />
                <span>{t("overview.bento.upload")}</span>
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums text-fg">
                <MetricFlow value={Number.isFinite(txNum) ? txNum : undefined} decimals={txDecimals} fallback="0" />
                <span className="ml-1 text-2xs font-normal text-fg-tertiary">{txParts.unit}</span>
              </span>
            </div>
          </div>
        </div>

        {/* 3. 集群平均 CPU / 内存 */}
        <div className="flex flex-col justify-between gap-1.5 py-2 compact:px-3.5 compact:py-0.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
            <Gauge aria-hidden strokeWidth={1.75} className="size-4 shrink-0 text-fg-tertiary" />
            <span>{t("overview.bento.clusterLoad")}</span>
          </span>
          <div className="flex items-center gap-4 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Cpu aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0 text-fg-tertiary" />
              <span className="text-sm font-semibold text-fg">
                {avgCpu !== undefined ? `${avgCpu.toFixed(0)}%` : "—"}
              </span>
            </span>
            <span aria-hidden className="h-3.5 w-px bg-line-subtle/60" />
            <span className="inline-flex items-center gap-1.5">
              <MemoryStick aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0 text-fg-tertiary" />
              <span className="text-sm font-semibold text-fg">
                {avgMem !== undefined ? `${avgMem.toFixed(0)}%` : "—"}
              </span>
            </span>
          </div>
        </div>

        {/* 4. 服务与证书状态 */}
        <div className="grid grid-cols-2 gap-2 py-2 compact:px-3 compact:py-0.5">
          <button
            type="button"
            onClick={onOpenServices}
            className="flex flex-col gap-0.5 rounded-lg px-2 py-1 text-left transition-colors duration-fast hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="inline-flex items-center gap-1 text-2xs text-fg-tertiary">
              <Layers aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
              <span className="truncate">{t("overview.strip.services")}</span>
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-fg">
              {servicesRunning}
              <span className="text-2xs font-normal text-fg-tertiary">/{servicesTotal}</span>
            </span>
            <span
              className={clsx(
                "truncate text-2xs",
                servicesFailed > 0 ? "font-medium text-state-danger" : "text-fg-tertiary",
              )}
            >
              {servicesFailed > 0
                ? t("overview.strip.failedCount", { n: servicesFailed })
                : t("overview.strip.certHealthy")}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCerts}
            className="flex flex-col gap-0.5 rounded-lg px-2 py-1 text-left transition-colors duration-fast hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="inline-flex items-center gap-1 text-2xs text-fg-tertiary">
              <ShieldCheck aria-hidden strokeWidth={1.75} className="size-3 shrink-0" />
              <span className="truncate">{t("overview.strip.certs")}</span>
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-fg">
              {certsTotal}
            </span>
            <span
              className={clsx(
                "truncate text-2xs",
                certsExpired > 0
                  ? "font-medium text-state-danger"
                  : certsExpiring > 0
                    ? "font-medium text-state-warning"
                    : "text-fg-tertiary",
              )}
            >
              {certSubtext}
            </span>
          </button>
        </div>

        {/* 5. 告警状态 + 星图开关 + 大盘入口 */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 compact:flex-nowrap compact:justify-end compact:pl-3.5 compact:pr-2 compact:pt-0">
          <button
            type="button"
            onClick={onFocusAlerts}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-subtle bg-inset/60 px-2.5 text-xs font-medium text-fg-secondary transition-colors duration-fast hover:border-line-default hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Bell aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0 text-fg-tertiary" />
            <span className="font-mono tabular-nums text-fg">{alertCount}</span>
            {alertCount > 0 ? (
              <span aria-hidden className="size-1.5 rounded-full bg-state-warning animate-breathe" />
            ) : null}
          </button>

          <button
            type="button"
            aria-expanded={mapOpen}
            aria-label={t("overview.bento.toggleMap")}
            onClick={() => setMapOpen((v) => !v)}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-line-subtle bg-inset/60 px-2.5 text-xs font-medium text-fg-secondary transition-colors duration-fast hover:border-line-default hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Globe aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0 text-fg-tertiary" />
            {mapOpen ? (
              <ChevronUp aria-hidden strokeWidth={1.75} className="size-3 text-fg-tertiary" />
            ) : (
              <ChevronDown aria-hidden strokeWidth={1.75} className="size-3 text-fg-tertiary" />
            )}
          </button>

          <AppLink
            to="/dashboard"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-subtle bg-inset/60 px-3 text-xs font-medium text-fg transition-colors duration-fast hover:border-line-strong hover:text-accent-fg"
          >
            <Gauge aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0 text-fg-tertiary" />
            <span>{t("overview.openDashboard")}</span>
            <NavigationCue kind="drill" className="text-fg-tertiary" />
          </AppLink>
        </div>
      </div>

      {/* L1：轻盈聚焦世界星图（可折叠，高度克制，不压迫主机墙） */}
      {mapOpen ? (
        <div data-cinematic-item="" data-surface="panel" className="ac-map-stage overflow-hidden">
          {mapHydrated ? (
            <WorldTopologyMap
              hosts={mapHosts}
              selectedRegion={selectedRegion}
              onSelectRegion={onSelectRegion}
              onSelectHost={onSelectHost}
              mode={mapMode}
              onModeChange={setOverviewMapMode}
              title={t("overview.bento.mapTitle")}
              locale={mapLocale}
              className="h-[280px] w-full compact:h-[304px]"
            />
          ) : (
            <div
              aria-hidden
              data-hydration-placeholder="world-map"
              className="h-[280px] min-h-[280px] w-full compact:h-[304px] compact:min-h-[304px]"
            />
          )}
        </div>
      ) : null}
    </section>
  );
}
