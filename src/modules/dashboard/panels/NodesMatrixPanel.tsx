import { useMemo } from "react";
import { Crosshair, Server } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../../i18n/i18n-context";
import { AppLink } from "../../../navigation";
import { Skeleton } from "../../../components/base/Skeleton";
import { asNodeStatus } from "../../fleet/public";
import { NodeStatusBadge } from "../../fleet/public";
import type { NodeTelemetrySnapshot } from "../../../contract/contract";


import { HairlineMeter, MetricIcon, type HairlineMeterTone, type MetricIconKind } from "../../../components/visual";
import { PanelFrame, PermissionNotice } from "./panel-frame";

export function NodesMatrixPanel({
  className,
  nodes,
  loading,
  error,
  allowed,
  latestTelemetry,
  selectedNodeId,
  onFocusNode,
}: {
  className?: string;
  nodes: readonly { id: string; name: string; status: string }[] | undefined;
  loading: boolean;
  error: boolean;
  allowed: boolean;
  latestTelemetry: readonly NodeTelemetrySnapshot[];
  selectedNodeId: string;
  onFocusNode: (nodeId: string) => void;
}) {
  const { t } = useI18n();
  const sampleMap = useMemo(() => new Map(latestTelemetry.map((s) => [s.node_id, s])), [latestTelemetry]);

  const rows = useMemo(() => {
    const list = (nodes ?? []).map((n) => {
      const sample = sampleMap.get(n.id);
      const cpu = sample?.cpu_percent ?? 0;
      const mem = sample?.mem_used_bytes !== undefined && sample?.mem_total_bytes !== undefined && sample.mem_total_bytes > 0 ? (sample.mem_used_bytes / sample.mem_total_bytes) * 100 : 0;
      const disk = sample?.disk_used_bytes !== undefined && sample?.disk_total_bytes !== undefined && sample.disk_total_bytes > 0 ? (sample.disk_used_bytes / sample.disk_total_bytes) * 100 : 0;
      return {
        id: n.id,
        name: n.name || n.id,
        status: asNodeStatus(n.status),
        hasTelemetry: Boolean(sample),
        cpu,
        mem,
        disk,
        load1: sample?.load1 ?? 0,
        rxBps: sample?.net_rx_bps ?? 0,
        txBps: sample?.net_tx_bps ?? 0,
      };
    });
    return list.sort((a, b) => b.cpu - a.cpu);
  }, [nodes, sampleMap]);

  return (
    <PanelFrame
      id="nodes"
      title={t("dashboard.panel.nodes")}
      icon={<Server aria-hidden className="size-4" />}
      link={{ to: "/governance/enroll" }}
      className={className}
    >
      {!allowed ? (
        <PermissionNotice op="node.list" />
      ) : loading ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-9 w-full rounded" />
          <Skeleton className="h-9 w-full rounded" />
          <Skeleton className="h-9 w-full rounded" />
        </div>
      ) : error ? (
        <p className="text-xs text-state-danger">{t("overview.loadFailed")}</p>
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-xs text-fg-tertiary">{t("dashboard.nodes.empty")}</p>
      ) : (
        <ul className="-mx-1.5 flex flex-col divide-y divide-line-subtle">
          {rows.slice(0, 8).map((row) => {
            const focused = selectedNodeId === row.id;
            return (
              <li
                key={row.id}
                className={clsx(
                  "flex items-center gap-2.5 rounded-md px-1.5 py-2 transition-colors hover:bg-hover",
                  focused && "bg-accent-tint/40",
                )}
              >
                <AppLink
                  to="/hosts/$hostId"
                  params={{ hostId: row.id }}
                  className="flex min-w-0 flex-1 flex-col gap-1 focus-visible:outline-none"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-mono text-xs font-medium text-fg">{row.name}</span>
                      <NodeStatusBadge status={row.status} />
                    </span>
                    <span className="shrink-0 font-mono text-2xs text-fg-tertiary tabular-nums">
                      {row.hasTelemetry
                        ? `CPU ${row.cpu.toFixed(0)}% · Mem ${row.mem.toFixed(0)}% · L1 ${row.load1.toFixed(2)}`
                        : t("nodes.telemetry.waiting")}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <MeterBar icon="cpu" label="CPU" pct={row.cpu} tone={row.cpu >= 85 ? "danger" : row.cpu >= 65 ? "warning" : "cpu"} offline={!row.hasTelemetry} />
                    <MeterBar icon="memory" label="MEM" pct={row.mem} tone={row.mem >= 85 ? "danger" : row.mem >= 70 ? "warning" : "memory"} offline={!row.hasTelemetry} />
                    <MeterBar icon="disk" label="DSK" pct={row.disk} tone={row.disk >= 90 ? "danger" : row.disk >= 75 ? "warning" : "disk"} offline={!row.hasTelemetry} />
                  </div>
                </AppLink>
                <button
                  type="button"
                  onClick={() => onFocusNode(row.id)}
                  title={focused ? t("dashboard.nodes.unfocus") : t("dashboard.nodes.focus")}
                  aria-label={focused ? t("dashboard.nodes.unfocus") : t("dashboard.nodes.focus")}
                  aria-pressed={focused}
                  className={clsx(
                    "grid size-7 shrink-0 place-items-center rounded border transition-colors",
                    focused
                      ? "border-accent-fg/50 bg-accent-tint text-accent-fg"
                      : "border-transparent text-fg-tertiary hover:border-line-subtle hover:text-fg",
                  )}
                >
                  <Crosshair aria-hidden className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </PanelFrame>
  );
}

function MeterBar({
  icon,
  label,
  pct,
  tone,
  offline,
}: {
  icon: MetricIconKind;
  label: string;
  pct: number;
  tone: HairlineMeterTone;
  offline: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <MetricIcon kind={icon} size="xs" />
      <span className="font-mono text-[10px] text-fg-tertiary">{label}</span>
      <HairlineMeter value={pct} tone={tone} offline={offline} size="xs" label={label} className="min-w-0 flex-1" />
    </div>
  );
}
