import { clsx } from "clsx";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { NodeTelemetrySnapshot } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { SpotlightCard } from "../../runtime/motion";
import { StatusIndicator } from "../../components/base/StatusIndicator";
import { MetricFlow, OpticalRingGauge } from "../../components/visual";
import { CapabilityBadges } from "../../domain-ui/visual";
import type { ResolvedHostMeta } from "../../node-scope/host-meta";
import type { NodeRecord } from "../fleet/public";
import { fmtBytes, fmtUptime, ringTone, splitRate } from "./node-telemetry-format";
import { unixSeconds } from "../../primitive/time";

export interface NodeCockpitHeroProps {
  node: NodeRecord;
  meta: ResolvedHostMeta;
  online: boolean;
  latest: NodeTelemetrySnapshot | undefined;
  cpuPct: number | undefined;
  memPct: number | undefined;
  diskPct: number | undefined;
  totalTraffic: number | undefined;
  now: number;
}

/** 顶部电影感光学驾驶舱 Hero（左活体脉搏 + 右三枚光学弧环仪表与实时网速条） */
export function NodeCockpitHero({
  node: n,
  meta,
  online,
  latest,
  cpuPct,
  memPct,
  diskPct,
  totalTraffic,
  now,
}: NodeCockpitHeroProps) {
  const { t, format } = useI18n();
  return (
            <section
              data-cockpit-stage=""
              aria-label={t("nodes.detail.title")}
              className="mb-6"
            >
              <SpotlightCard
                glow={online ? "accent" : "subtle"}
                className={clsx(
                  "p-5 sm:p-6 backdrop-blur-(--surface-blur)",
                  !online && "opacity-75",
                )}
              >
                <span aria-hidden className="ac-kpi-specular" />

                <div className="grid grid-cols-1 gap-6 compact:grid-cols-[minmax(0,38fr)_minmax(0,62fr)] compact:items-center">
                  {/* 左侧：主机活体脉搏、运行时长、心跳与能力水晶微徽章 */}
                  <div className="flex flex-col justify-between gap-4 compact:border-r compact:border-line-subtle/45 compact:pr-6">
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-2 text-2xs font-medium uppercase tracking-widest text-fg-tertiary">
                        <StatusIndicator state={online ? "online" : "offline"} size="header" className="-mx-1" />
                        <span>{online ? t("nodes.telemetry.liveTitle") : t("nodes.kpi.offlineSub")}</span>
                      </div>

                      <div className="flex items-baseline gap-3">
                        <span className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-fg sm:text-[2.25rem]">
                          {latest?.uptime_sec !== undefined ? fmtUptime(latest.uptime_sec) : "—"}
                        </span>
                        <span className="text-xs text-fg-tertiary">
                          {t("nodes.kpi.uptimeNet")}
                        </span>
                      </div>

                      <p className="font-mono text-xs tabular-nums text-fg-secondary">
                        {latest
                          ? t("nodes.kpi.loadSub", {
                              l1: latest.load1 !== undefined ? latest.load1.toFixed(2) : "—",
                              l5: latest.load5 !== undefined ? latest.load5.toFixed(2) : "—",
                              l15: latest.load15 !== undefined ? latest.load15.toFixed(2) : "—",
                            })
                          : !online
                            ? t("nodes.kpi.offlineSub")
                            : t("nodes.telemetry.waiting")}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line-subtle/45 pt-3.5 text-xs">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-2xs text-fg-tertiary">{t("nodes.spec.heartbeat")}</span>
                        <span className="font-mono font-medium tabular-nums text-fg">
                          {n.lastSeen ? format.relative(unixSeconds(n.lastSeen), unixSeconds(now)) : "—"}
                        </span>
                      </div>
                      <span aria-hidden className="h-5 w-px bg-line-subtle/50" />
                      <div className="flex flex-col gap-0.5">
                        <span className="text-2xs text-fg-tertiary">{t("nodes.spec.generation")}</span>
                        <span className="font-mono font-medium tabular-nums text-fg">
                          #{n.appliedGeneration}
                          {n.pendingGeneration > n.appliedGeneration ? ` → #${n.pendingGeneration}` : ""}
                        </span>
                      </div>
                    </div>

                    {meta.capabilities.length > 0 ? (
                      <div className="pt-0.5">
                        <CapabilityBadges capabilities={meta.capabilities} max={4} />
                      </div>
                    ) : null}
                  </div>

                  {/* 右侧：3 枚精密光学弧形仪表（CPU / 内存 / 磁盘）+ 实时网速流光条 */}
                  <div className="flex flex-col gap-4">
                    <div className="grid grid-cols-1 gap-4 narrow:grid-cols-3">
                      <OpticalRingGauge
                        label={t("nodes.kpi.cpu")}
                        value={cpuPct}
                        subtext={
                          latest?.load1 !== undefined
                            ? `Load ${latest.load1.toFixed(2)}`
                            : !online
                              ? t("nodes.kpi.offlineSub")
                              : t("nodes.telemetry.waiting")
                        }
                        tone={ringTone(cpuPct, "cpu")}
                        offline={!online}
                        size={118}
                      />
                      <OpticalRingGauge
                        label={t("nodes.kpi.memory")}
                        value={memPct}
                        subtext={
                          latest?.mem_used_bytes !== undefined && latest?.mem_total_bytes !== undefined && latest.mem_total_bytes > 0
                            ? `${fmtBytes(latest.mem_used_bytes)} / ${fmtBytes(latest.mem_total_bytes)}`
                            : "—"
                        }
                        tone={ringTone(memPct, "memory")}
                        offline={!online}
                        size={118}
                      />
                      <OpticalRingGauge
                        label={t("nodes.kpi.disk")}
                        value={diskPct}
                        subtext={
                          latest?.disk_used_bytes !== undefined && latest?.disk_total_bytes !== undefined && latest.disk_total_bytes > 0
                            ? `${fmtBytes(latest.disk_used_bytes)} / ${fmtBytes(latest.disk_total_bytes)}`
                            : "—"
                        }
                        tone={ringTone(diskPct, "disk")}
                        offline={!online}
                        size={118}
                      />
                    </div>

                    {/* 实时网速流光微条 */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle/45 pt-3.5 text-xs">
                      <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1.5 text-fg">
                          <span
                            aria-hidden
                            className={clsx(
                              "size-1.5 rounded-full bg-accent",
                              online && latest && "animate-telemetry-pulse",
                            )}
                          />
                          <ArrowDownRight aria-hidden className="size-3.5 text-accent-fg" />
                          <span className="font-semibold">
                            {latest?.net_rx_bps !== undefined ? (
                              <>
                                <MetricFlow value={splitRate(latest.net_rx_bps).value} decimals={splitRate(latest.net_rx_bps).decimals} />
                                <span className="ml-1 text-2xs font-normal text-fg-tertiary">{splitRate(latest.net_rx_bps).unit}</span>
                              </>
                            ) : (
                              "—"
                            )}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-fg-secondary">
                          <ArrowUpRight aria-hidden className="size-3.5 text-fg-tertiary" />
                          <span>
                            {latest?.net_tx_bps !== undefined ? (
                              <>
                                <MetricFlow value={splitRate(latest.net_tx_bps).value} decimals={splitRate(latest.net_tx_bps).decimals} />
                                <span className="ml-1 text-2xs font-normal text-fg-tertiary">{splitRate(latest.net_tx_bps).unit}</span>
                              </>
                            ) : (
                              "—"
                            )}
                          </span>
                        </span>
                      </div>
                      <span className="font-mono text-2xs tabular-nums text-fg-tertiary">
                        {t("nodes.spec.totalTraffic")}{" "}
                        <strong className="font-semibold text-fg-secondary">
                          {totalTraffic !== undefined ? fmtBytes(totalTraffic) : "—"}
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            </section>

  );
}
