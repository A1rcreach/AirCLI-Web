import { useId, useMemo } from "react";
import { Activity } from "lucide-react";
import { useI18n } from "../../../i18n/i18n-context";
import { describeCause } from "../../../access";
import { Skeleton } from "../../../components/base/Skeleton";
import { fmtWindowLabel } from "../format";
import type { NodeTelemetrySample } from "../../../contract/contract";
import { type DashboardWindowMinutes } from "../layout-prefs";
import { NetworkThroughputChart, ResourceTimelineChart } from "../charts";
import { aggregateTelemetrySeries, fmtBytesRate } from "../model";


import { PanelFrame, PermissionNotice } from "./panel-frame";

export function TelemetryPanel({
  className,
  seriesByNode,
  selectedNodeId,
  selectedNodeLabel,
  windowMinutes,
  loading,
  allowed,
  unavailableReason,
}: {
  className?: string;
  seriesByNode: ReadonlyMap<string, readonly NodeTelemetrySample[]>;
  selectedNodeId: string;
  selectedNodeLabel: string;
  windowMinutes: DashboardWindowMinutes;
  loading: boolean;
  allowed: boolean;
  unavailableReason?: Parameters<typeof describeCause>[0];
}) {
  const { t } = useI18n();
  const groupId = "dashboard-telemetry-" + useId();
  const points = useMemo(
    () => aggregateTelemetrySeries(seriesByNode, selectedNodeId, windowMinutes),
    [seriesByNode, selectedNodeId, windowMinutes],
  );
  const latest = points[points.length - 1];

  return (
    <PanelFrame
      id="telemetry"
      title={t("dashboard.panel.telemetry")}
      icon={<Activity aria-hidden className="size-4" />}
      subtitle={`${selectedNodeLabel} · ${fmtWindowLabel(windowMinutes)}`}
      link={{ to: "/governance/enroll" }}
      aside={
        latest ? (
          <div className="hidden items-center gap-3 font-mono text-2xs text-fg-secondary narrow:flex">
            <span>CPU {latest.cpuPercent.toFixed(1)}%</span>
            <span>Mem {latest.memPercent.toFixed(1)}%</span>
            <span>
              {t("nodes.telemetry.rx")} {fmtBytesRate(latest.rxBps)}
            </span>
            <span>
              {t("nodes.telemetry.tx")} {fmtBytesRate(latest.txBps)}
            </span>
          </div>
        ) : null
      }
      className={className}
    >
      {!allowed ? (
        <PermissionNotice op="node.telemetry.series" reason={unavailableReason} />
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 inspector:grid-cols-2">
          <Skeleton className="h-[220px] w-full rounded-md" />
          <Skeleton className="h-[220px] w-full rounded-md" />
        </div>
      ) : points.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-1.5 py-10 text-center text-xs text-fg-tertiary">
          <Activity aria-hidden className="size-5 text-fg-disabled" />
          <p>{t("dashboard.telemetry.empty")}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 inspector:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-fg-secondary">
              <span>{t("dashboard.telemetry.resourceTitle")}</span>
              {latest ? (
                <span className="font-mono text-2xs text-fg-tertiary">
                  {t("nodes.telemetry.disk")} {latest.diskPercent.toFixed(0)}%
                </span>
              ) : null}
            </div>
            <ResourceTimelineChart
              points={points}
              windowMinutes={windowMinutes}
              group={groupId}
              labels={{
                cpu: t("nodes.telemetry.cpu"),
                memory: t("nodes.telemetry.memory"),
                disk: t("nodes.telemetry.disk"),
                threshold: "95%",
              }}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-fg-secondary">
              <span>{t("dashboard.telemetry.networkTitle")}</span>
              {latest ? (
                <span className="font-mono text-2xs text-fg-tertiary">
                  ↓ {fmtBytesRate(latest.rxBps)} · ↑ {fmtBytesRate(latest.txBps)}
                </span>
              ) : null}
            </div>
            <NetworkThroughputChart
              points={points}
              windowMinutes={windowMinutes}
              group={groupId}
              labels={{
                network: t("nodes.telemetry.net"),
                rx: t("nodes.telemetry.rx"),
                tx: t("nodes.telemetry.tx"),
              }}
            />
          </div>
        </div>
      )}
    </PanelFrame>
  );
}
