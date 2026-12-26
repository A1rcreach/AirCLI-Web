import type { ReactNode } from "react";
import * as m from "motion/react-m";
import { Pencil } from "lucide-react";
import type { NodeTelemetrySnapshot, TelemetrySeriesPoint } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { TelemetryChartGroup } from "../../domain-ui/charts";
import { TelemetryChartGroupSkeleton } from "../../components/base/Skeleton";
import { SPRING_SNAPPY, SPRING_STAGE } from "../../runtime/motion";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { MetricFlow, MetricIcon, type MetricIconKind } from "../../components/visual";
import { CapabilityBadges, OsBadge, RegionBadge } from "../../domain-ui/visual";
import type { ResolvedHostMeta } from "../../node-scope/host-meta";
import { SharedSurface } from "../../runtime/shared-element";
import { sharedId } from "../../primitive/shared-id";
import { staleHint, type NodeRecord } from "../fleet/public";
import { fmtBytes, fmtRate } from "./node-telemetry-format";
import { unixSeconds } from "../../primitive/time";

/** 磨砂水晶侧栏发丝分隔键值条目 */
function SpecRailRow({
  icon,
  label,
  value,
  subtext,
}: {
  readonly icon: MetricIconKind;
  readonly label: string;
  readonly value: ReactNode;
  readonly subtext?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5 first:pt-1 last:pb-1">
      <div className="flex shrink-0 items-center gap-1.5 pt-0.5 text-xs text-fg-tertiary">
        <MetricIcon kind={icon} size="xs" toneClass="text-fg-tertiary" />
        <span>{label}</span>
      </div>
      <div className="min-w-0 text-right">
        <div className="truncate text-xs font-medium text-fg">{value}</div>
        {subtext ? (
          <div className="mt-0.5 truncate font-mono text-2xs text-fg-tertiary">{subtext}</div>
        ) : null}
      </div>
    </div>
  );
}

export interface NodeTelemetryBentoProps {
  node: NodeRecord;
  meta: ResolvedHostMeta;
  mapLocale: "zh" | "en";
  online: boolean;
  latest: NodeTelemetrySnapshot | undefined;
  series: readonly TelemetrySeriesPoint[];
  resolution?: "raw" | "1m" | "10m";
  telemetryLoading?: boolean;
  totalTraffic: number | undefined;
  cpuModelText: string;
  now: number;
  windowMinutes: number;
  onWindowMinutesChange: (minutes: number) => void;
  onEdit?: () => void;
}

/** 主体非对称 65% : 35% Bento 驾驶舱（左实时遥测大曲线舞台 / 右磨砂水晶系统规格侧栏） */
export function NodeTelemetryBento({
  node: n,
  meta,
  mapLocale,
  online,
  latest,
  series,
  resolution = "raw",
  telemetryLoading = false,
  totalTraffic,
  cpuModelText,
  now,
  windowMinutes,
  onWindowMinutesChange,
  onEdit,
}: NodeTelemetryBentoProps) {
  const { t, format } = useI18n();
  const telemetry = { series };
  const setWindowMinutes = onWindowMinutesChange;

  return (
            <section
              data-cockpit-stage=""
              className="mb-6 grid grid-cols-1 gap-5 compact:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] compact:items-start"
            >
              {/* 左侧 65%：实时遥测大曲线核心舞台 */}
              <SharedSurface
                id={sharedId("host", n.id, "surface")}
                className="flex min-w-0 flex-col gap-4 rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) bg-(image:--card-sheen) p-5 shadow-(--card-shadow) backdrop-blur-(--surface-blur)"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    {latest ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 font-mono text-fg">
                          <MetricIcon kind="cpu" size="xs" />
                          <span>
                            CPU {latest.cpu_percent !== undefined ? <MetricFlow value={latest.cpu_percent} decimals={1} suffix="%" /> : "—"}
                          </span>
                        </span>
                        <span className="font-mono text-fg-secondary">
                          Load {latest.load1 !== undefined ? latest.load1.toFixed(2) : "—"} / {latest.load5 !== undefined ? latest.load5.toFixed(2) : "—"} / {latest.load15 !== undefined ? latest.load15.toFixed(2) : "—"}
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-mono text-fg-secondary">
                          <MetricIcon kind="memory" size="xs" />
                          <span>
                            Mem{" "}
                            {latest.mem_used_bytes !== undefined && latest.mem_total_bytes !== undefined && latest.mem_total_bytes > 0
                              ? ((latest.mem_used_bytes / latest.mem_total_bytes) * 100).toFixed(1) + "%"
                              : "—"}
                          </span>
                        </span>
                      </>
                    ) : (
                      <span className="text-fg-tertiary">
                        {!online ? t("nodes.kpi.offlineSub") : n.labels.role === "spoke" ? t("nodes.telemetry.spokePaused") : t("nodes.telemetry.waiting")}
                      </span>
                    )}
                  </div>
                  <div
                    role="group"
                    aria-label={t("nodes.telemetry.windowAria")}
                    className="inline-flex rounded-lg border border-line-subtle bg-inset/70 p-0.5"
                  >
                    {([15, 60, 360, 1440, 10080, 43200] as const).map((mins) => {
                      const active = windowMinutes === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          aria-pressed={active}
                          data-sound="switch"
                          onClick={() => setWindowMinutes(mins)}
                          className={`relative rounded-md px-2.5 py-1 font-mono text-xs transition-colors ${
                            active ? "font-medium text-fg" : "text-fg-tertiary hover:text-fg"
                          }`}
                        >
                          {active ? (
                            <m.span
                              layoutId="node-telemetry-window-pill"
                              transition={SPRING_SNAPPY}
                              aria-hidden
                              className="absolute inset-0 rounded-md bg-(--card-bg) shadow-(--card-shadow)"
                            />
                          ) : null}
                          <span className="relative z-1">{mins < 60 ? `${mins}m` : mins < 1440 ? `${mins / 60}h` : `${mins / 1440}d`}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                {telemetry.series.length > 0 ? (
                  <TelemetryChartGroup
                    points={telemetry.series}
                    resolution={resolution}
                    labels={{
                      cpu: t("nodes.telemetry.cpu"),
                      memory: t("nodes.telemetry.memory"),
                      disk: t("nodes.telemetry.disk"),
                      network: t("nodes.telemetry.net"),
                      rx: t("nodes.telemetry.rx"),
                      tx: t("nodes.telemetry.tx"),
                      threshold: "95%",
                    }}
                  />
                ) : online && telemetryLoading ? (
                  <TelemetryChartGroupSkeleton count={4} label={t("nodes.telemetry.waiting")} />
                ) : null}
              </SharedSurface>

              {/* 右侧 35%：磨砂水晶系统规格与控制面侧栏（清晰分组 + 发丝分隔，零框套框噪音） */}
              <m.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...SPRING_STAGE, delay: 0.1 }}
                className="min-w-0"
              >
                <Card as="section" className="backdrop-blur-(--surface-blur)">
                  <CardHeader
                    title={
                      <span className="inline-flex items-center gap-2">
                        <MetricIcon kind="hosts" size="sm" toneClass="text-fg-tertiary" />
                        <span>{t("nodes.spec.hwTitle")}</span>
                        {staleHint(n.status, n.inventoryStale, n.hostCapabilitiesStale) ? (
                          <Badge tone="warning">{t("nodes.inventory.stale")}</Badge>
                        ) : null}
                      </span>
                    }
                    actions={
                      onEdit ? (
                        <Button size="sm" icon={<Pencil aria-hidden className="size-3.5" />} onClick={onEdit}>
                          {t("nodes.edit.title")}
                        </Button>
                      ) : undefined
                    }
                  />
                  <CardBody className="flex flex-col gap-5">
                    <div className="divide-y divide-line-subtle/45">
                      <SpecRailRow
                        icon="cpu"
                        label={t("nodes.spec.cpuModel")}
                        value={<span className="font-mono">{cpuModelText}</span>}
                        subtext={n.id}
                      />
                      <SpecRailRow
                        icon="runtimes"
                        label={t("nodes.spec.os")}
                        value={meta.os.label || meta.os.arch ? <OsBadge os={meta.os} showArch /> : t("nodes.spec.unknown")}
                        subtext={n.labels.kernel || n.labels.ip || undefined}
                      />
                      <SpecRailRow
                        icon="region"
                        label={t("nodes.spec.region")}
                        value={<RegionBadge region={meta.region} locale={mapLocale} fallback={t("nodes.spec.unknown")} />}
                        subtext={n.labels.provider || n.labels.isp || undefined}
                      />
                      <SpecRailRow
                        icon="uptime"
                        label={t("nodes.spec.heartbeat")}
                        value={
                          n.lastSeen ? (
                            <span className="font-mono tabular-nums">{format.relative(unixSeconds(n.lastSeen), unixSeconds(now))}</span>
                          ) : (
                            "—"
                          )
                        }
                        subtext={n.lastSeen ? format.dateTime(unixSeconds(n.lastSeen)) : undefined}
                      />
                    </div>

                    <div className="border-t border-line-subtle/60 pt-4">
                      <div className="mb-2 flex items-center gap-2 text-2xs font-medium uppercase tracking-wider text-fg-tertiary">
                        <MetricIcon kind="network" size="xs" toneClass="text-fg-tertiary" />
                        <span>{t("nodes.spec.netTitle")}</span>
                      </div>
                      <div className="divide-y divide-line-subtle/45">
                        <SpecRailRow
                          icon="network"
                          label={t("nodes.spec.liveRate")}
                          value={
                            latest && (latest.net_tx_bps !== undefined || latest.net_rx_bps !== undefined) ? (
                              <span className="font-mono tabular-nums">
                                ↑ {latest.net_tx_bps !== undefined ? fmtRate(latest.net_tx_bps) : "—"} · ↓ {latest.net_rx_bps !== undefined ? fmtRate(latest.net_rx_bps) : "—"}
                              </span>
                            ) : (
                              "—"
                            )
                          }
                          subtext={
                            latest?.swap_used_bytes !== undefined && latest?.swap_total_bytes !== undefined && latest.swap_total_bytes > 0
                              ? `${t("nodes.spec.swap")} ${fmtBytes(latest.swap_used_bytes)} / ${fmtBytes(latest.swap_total_bytes)}`
                              : undefined
                          }
                        />
                        <SpecRailRow
                          icon="traffic"
                          label={t("nodes.spec.totalTraffic")}
                          value={
                            <span className="font-mono tabular-nums">
                              {totalTraffic !== undefined ? fmtBytes(totalTraffic) : "—"}
                            </span>
                          }
                          subtext={
                            latest?.net_tx_total_bytes !== undefined && latest?.net_rx_total_bytes !== undefined
                              ? `↑ ${fmtBytes(latest.net_tx_total_bytes)} · ↓ ${fmtBytes(latest.net_rx_total_bytes)}`
                              : undefined
                          }
                        />
                        <SpecRailRow
                          icon="sync"
                          label={t("nodes.spec.generation")}
                          value={
                            <span className="font-mono tabular-nums">
                              #{n.appliedGeneration}
                              {n.pendingGeneration > n.appliedGeneration ? ` → #${n.pendingGeneration}` : ""}
                            </span>
                          }
                          subtext={n.joinedAt ? format.dateTime(unixSeconds(n.joinedAt)) : undefined}
                        />
                        <SpecRailRow
                          icon="security"
                          label={t("nodes.spec.capabilities")}
                          value={
                            meta.capabilities.length > 0 ? (
                              <CapabilityBadges capabilities={meta.capabilities} max={3} />
                            ) : (
                              <span className="text-fg-tertiary">—</span>
                            )
                          }
                        />
                      </div>
                    </div>
                  </CardBody>
                </Card>
              </m.div>
            </section>

  );
}
