import type { NodeTelemetrySnapshot } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { Badge } from "../../components/base/Badge";
import { HairlineMeter, MetricIcon } from "../../components/visual";
import { fmtBytes, fmtRate, pct } from "./node-telemetry-format";

export interface NodeDetailPanelsProps {
  readonly latest: NodeTelemetrySnapshot | undefined;
}

function hasDetailFields(s: NodeTelemetrySnapshot | undefined): s is NodeTelemetrySnapshot {
  if (!s) return false;
  return Boolean(
    (s.mounts && s.mounts.length > 0) ||
      (s.nics && s.nics.length > 0) ||
      s.disk_read_bps !== undefined ||
      s.disk_write_bps !== undefined ||
      s.disk_io_util_pct !== undefined ||
      s.psi_cpu_some !== undefined ||
      s.psi_mem_some !== undefined ||
      s.psi_io_some !== undefined ||
      s.tcp_conn !== undefined ||
      s.udp_conn !== undefined ||
      s.tcp_established !== undefined ||
      s.fd_used !== undefined ||
      s.process_count !== undefined ||
      s.thread_count !== undefined ||
      s.clock_synced !== undefined,
  );
}

function meterTone(v: number | undefined): "disk" | "warning" | "danger" {
  if (v === undefined) return "disk";
  if (v >= 90) return "danger";
  if (v >= 75) return "warning";
  return "disk";
}

function fmtPct(v: number | undefined): string {
  return v !== undefined && Number.isFinite(v) ? v.toFixed(1) + "%" : "—";
}

function fmtInt(v: number | undefined): string {
  return v !== undefined && Number.isFinite(v) ? Math.round(v).toLocaleString() : "—";
}

/**
 * Sentinel P1 细分面板：本地挂载点、磁盘 I/O、分网卡速率与错包/丢包、系统压力（PSI / 连接 / FD / 进程 / 时钟）。
 * 当角色受 FieldSet 裁剪无 detail 字段（如 member）或主机离线时，整块优雅隐藏。
 */
export function NodeDetailPanels({ latest }: NodeDetailPanelsProps) {
  const { t } = useI18n();
  if (!hasDetailFields(latest)) return null;

  const hasMounts = Boolean(latest.mounts && latest.mounts.length > 0);
  const hasDiskIO =
    latest.disk_read_bps !== undefined ||
    latest.disk_write_bps !== undefined ||
    latest.disk_io_util_pct !== undefined;
  const hasNics = Boolean(latest.nics && latest.nics.length > 0);
  const hasPressure =
    latest.psi_cpu_some !== undefined ||
    latest.psi_mem_some !== undefined ||
    latest.psi_io_some !== undefined ||
    latest.tcp_conn !== undefined ||
    latest.udp_conn !== undefined ||
    latest.tcp_established !== undefined ||
    latest.fd_used !== undefined ||
    latest.process_count !== undefined ||
    latest.thread_count !== undefined ||
    latest.clock_synced !== undefined;

  const fdPct =
    latest.fd_used !== undefined && latest.fd_max !== undefined && latest.fd_max > 0
      ? pct(latest.fd_used, latest.fd_max)
      : undefined;

  return (
    <section
      data-sentinel-detail-panels=""
      aria-label={t("nodes.detail.p1Title")}
      className="mb-6 grid grid-cols-1 gap-5 compact:grid-cols-2"
    >
      {hasMounts ? (
        <Card as="div" className="backdrop-blur-(--surface-blur)">
          <CardHeader
            title={
              <span className="inline-flex items-center gap-2">
                <MetricIcon kind="disk" size="xs" toneClass="text-fg-tertiary" />
                <span>{t("nodes.detail.mounts")}</span>
              </span>
            }
          />
          <CardBody className="divide-y divide-line-subtle/45">
            {(latest.mounts ?? []).map((m) => {
              const usedPct = pct(m.used_bytes, m.total_bytes);
              return (
                <div key={m.mount} className="flex flex-col gap-1.5 py-2.5 first:pt-0.5 last:pb-0.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-mono font-medium text-fg" title={m.mount}>
                        {m.mount}
                      </span>
                      <span className="shrink-0 rounded bg-inset/80 px-1.5 py-0.5 font-mono text-2xs text-fg-tertiary">
                        {m.fs}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-fg">
                      {usedPct !== undefined ? usedPct.toFixed(1) + "%" : "—"}
                    </span>
                  </div>
                  <HairlineMeter value={usedPct} tone={meterTone(usedPct)} size="xs" />
                  <div className="flex items-center justify-between gap-2 font-mono text-2xs tabular-nums text-fg-tertiary">
                    <span>
                      {fmtBytes(m.used_bytes)} / {fmtBytes(m.total_bytes)}
                    </span>
                    {m.inode_used_pct !== undefined ? (
                      <span>
                        {t("nodes.detail.inode")} {m.inode_used_pct.toFixed(1)}%
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </CardBody>
        </Card>
      ) : null}

      {hasDiskIO ? (
        <Card as="div" className="backdrop-blur-(--surface-blur)">
          <CardHeader
            title={
              <span className="inline-flex items-center gap-2">
                <MetricIcon kind="disk" size="xs" toneClass="text-fg-tertiary" />
                <span>{t("nodes.detail.diskIo")}</span>
              </span>
            }
          />
          <CardBody className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <span className="text-2xs text-fg-tertiary">{t("nodes.detail.readRate")}</span>
                <span className="font-mono text-sm font-semibold tabular-nums text-fg">
                  {latest.disk_read_bps !== undefined ? fmtRate(latest.disk_read_bps) : "—"}
                </span>
                {latest.disk_read_iops !== undefined ? (
                  <span className="font-mono text-2xs tabular-nums text-fg-tertiary">
                    {Math.round(latest.disk_read_iops)} IOPS
                  </span>
                ) : null}
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-2xs text-fg-tertiary">{t("nodes.detail.writeRate")}</span>
                <span className="font-mono text-sm font-semibold tabular-nums text-fg">
                  {latest.disk_write_bps !== undefined ? fmtRate(latest.disk_write_bps) : "—"}
                </span>
                {latest.disk_write_iops !== undefined ? (
                  <span className="font-mono text-2xs tabular-nums text-fg-tertiary">
                    {Math.round(latest.disk_write_iops)} IOPS
                  </span>
                ) : null}
              </div>
            </div>
            {latest.disk_io_util_pct !== undefined ? (
              <div className="flex flex-col gap-1.5 border-t border-line-subtle/45 pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-fg-secondary">{t("nodes.detail.ioUtil")}</span>
                  <span className="font-mono font-semibold tabular-nums text-fg">
                    {fmtPct(latest.disk_io_util_pct)}
                  </span>
                </div>
                <HairlineMeter
                  value={Math.max(0, Math.min(100, latest.disk_io_util_pct))}
                  tone={meterTone(latest.disk_io_util_pct)}
                  size="xs"
                />
              </div>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      {hasNics ? (
        <Card as="div" className="backdrop-blur-(--surface-blur)">
          <CardHeader
            title={
              <span className="inline-flex items-center gap-2">
                <MetricIcon kind="network" size="xs" toneClass="text-fg-tertiary" />
                <span>{t("nodes.detail.nics")}</span>
              </span>
            }
          />
          <CardBody className="divide-y divide-line-subtle/45">
            {(latest.nics ?? []).map((nic) => {
              const errs = nic.rx_errs + nic.tx_errs;
              const drops = nic.rx_drop + nic.tx_drop;
              const hasIssues = errs > 0 || drops > 0;
              return (
                <div key={nic.name} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0.5 last:pb-0.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-mono text-xs font-medium text-fg">{nic.name}</span>
                    {hasIssues ? (
                      <Badge tone="warning">
                        {t("nodes.detail.nicErrDrop", { errs: String(errs), drops: String(drops) })}
                      </Badge>
                    ) : (
                      <span className="font-mono text-2xs tabular-nums text-fg-tertiary">
                        {t("nodes.detail.nicClean")}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums text-fg-secondary">
                    <span>↓ {nic.rx_bps !== undefined ? fmtRate(nic.rx_bps) : "—"}</span>
                    <span>↑ {nic.tx_bps !== undefined ? fmtRate(nic.tx_bps) : "—"}</span>
                  </div>
                </div>
              );
            })}
          </CardBody>
        </Card>
      ) : null}

      {hasPressure ? (
        <Card as="div" className="backdrop-blur-(--surface-blur)">
          <CardHeader
            title={
              <span className="inline-flex items-center gap-2">
                <MetricIcon kind="cpu" size="xs" toneClass="text-fg-tertiary" />
                <span>{t("nodes.detail.pressure")}</span>
              </span>
            }
            actions={
              latest.clock_synced !== undefined ? (
                <Badge tone={latest.clock_synced ? "success" : "warning"}>
                  {latest.clock_synced ? t("nodes.detail.clockSynced") : t("nodes.detail.clockUnsynced")}
                </Badge>
              ) : undefined
            }
          />
          <CardBody className="divide-y divide-line-subtle/45">
            {latest.psi_cpu_some !== undefined ||
            latest.psi_mem_some !== undefined ||
            latest.psi_io_some !== undefined ? (
              <div className="grid grid-cols-3 gap-3 pb-3">
                <div>
                  <div className="text-2xs text-fg-tertiary">PSI CPU</div>
                  <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-fg">
                    {fmtPct(latest.psi_cpu_some)}
                  </div>
                </div>
                <div>
                  <div className="text-2xs text-fg-tertiary">PSI Mem</div>
                  <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-fg">
                    {fmtPct(latest.psi_mem_some)}
                  </div>
                </div>
                <div>
                  <div className="text-2xs text-fg-tertiary">PSI I/O</div>
                  <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-fg">
                    {fmtPct(latest.psi_io_some)}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-fg-tertiary">TCP / ESTAB</span>
                <span className="font-mono tabular-nums text-fg">
                  {fmtInt(latest.tcp_conn)} / {fmtInt(latest.tcp_established)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-fg-tertiary">UDP</span>
                <span className="font-mono tabular-nums text-fg">{fmtInt(latest.udp_conn)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-fg-tertiary">{t("nodes.detail.fdUsage")}</span>
                <span className="font-mono tabular-nums text-fg">
                  {latest.fd_used !== undefined && latest.fd_max !== undefined
                    ? fmtInt(latest.fd_used) + (fdPct !== undefined ? " (" + fdPct.toFixed(1) + "%)" : "")
                    : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-fg-tertiary">{t("nodes.detail.procsThreads")}</span>
                <span className="font-mono tabular-nums text-fg">
                  {fmtInt(latest.process_count)} / {fmtInt(latest.thread_count)}
                </span>
              </div>
            </div>
          </CardBody>
        </Card>
      ) : null}
    </section>
  );
}
