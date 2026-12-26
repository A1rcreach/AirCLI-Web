import { useMemo } from "react";
import { Boxes } from "lucide-react";
import { useI18n } from "../../../i18n/i18n-context";
import { AppLink } from "../../../navigation";
import { LOCAL_HOST_ID } from "../../../primitive/local-host";
import { Skeleton } from "../../../components/base/Skeleton";
import { DistributionDonut, useChartTheme, type DonutSlice } from "../../../components/charts";
import { PHASES } from "../../services/public";
import type { Service } from "../../services/public";
import { phaseCounts } from "../../services/public";
import { usePhaseLabel } from "../../services/public";
import { PhaseText } from "../../services/public";


import { PanelFrame, PermissionNotice } from "./panel-frame";

export function ServicesPanel({
  className,
  services,
  loading,
  error,
  allowed,
}: {
  className?: string;
  services: readonly Service[] | undefined;
  loading: boolean;
  error: boolean;
  allowed: boolean;
}) {
  const { t } = useI18n();
  const label = usePhaseLabel();
  const chartTheme = useChartTheme();

  const phaseColor = useMemo<Record<(typeof PHASES)[number], string>>(
    () => ({
      running: chartTheme.success,
      starting: chartTheme.info,
      stopping: chartTheme.info,
      paused: chartTheme.warm,
      degraded: chartTheme.warning,
      failed: chartTheme.danger,
      stopped: chartTheme.textMuted,
      absent: chartTheme.textMuted,
      unknown: chartTheme.gridLine,
    }),
    [chartTheme],
  );

  const all = useMemo(() => services ?? [], [services]);
  const counts = useMemo(() => phaseCounts(all), [all]);
  const present = useMemo(() => PHASES.filter((ph) => (counts.get(ph) ?? 0) > 0), [counts]);
  const slices = useMemo<readonly DonutSlice[]>(
    () => present.map((ph) => ({ name: label(ph), value: counts.get(ph) ?? 0, color: phaseColor[ph] })),
    [present, counts, label, phaseColor],
  );
  const attention = useMemo(
    () => all.filter((s) => s.phase === "failed" || s.phase === "degraded" || s.phase === "stopped"),
    [all],
  );

  return (
    <PanelFrame
      id="services"
      title={t("dashboard.panel.services")}
      icon={<Boxes aria-hidden className="size-4" />}
      link={{ to: "/hosts/$hostId/services", params: { hostId: LOCAL_HOST_ID } }}
      className={className}
    >
      {!allowed ? (
        <PermissionNotice op="service.list" />
      ) : loading ? (
        <Skeleton className="h-36 w-full rounded-md" />
      ) : error ? (
        <p className="text-xs text-state-danger">{t("overview.loadFailed")}</p>
      ) : all.length === 0 ? (
        <p className="py-6 text-center text-xs text-fg-tertiary">{t("services.empty")}</p>
      ) : (
        <div className="flex flex-1 flex-col gap-3">
          <div className="flex items-center gap-4">
            <div className="relative size-[110px] shrink-0">
              <DistributionDonut slices={slices} height={110} label={t("module.services")} />
              <div className="pointer-events-none absolute inset-0 grid place-items-center">
                <div className="flex flex-col items-center">
                  <span className="font-mono text-lg leading-5 font-semibold text-state-success">
                    {counts.get("running") ?? 0}
                  </span>
                  <span className="text-[10px] text-fg-tertiary">{t("overview.services.running")}</span>
                </div>
              </div>
            </div>
            <ul className="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1.5 text-xs text-fg-secondary">
              {present.map((ph) => (
                <li key={ph} className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="size-2 rounded-full" style={{ background: phaseColor[ph] }} />
                  <span>{label(ph)}</span>
                  <span className="font-mono font-medium text-fg">{counts.get(ph)}</span>
                </li>
              ))}
            </ul>
          </div>
          {attention.length > 0 ? (
            <ul className="-mx-1.5 flex flex-col divide-y divide-line-subtle border-t border-line-subtle pt-1">
              {attention.slice(0, 5).map((svc) => (
                <li key={svc.name}>
                  <AppLink
                    to="/hosts/$hostId/services/$name"
                    params={{ hostId: LOCAL_HOST_ID, name: svc.name }}
                    className="flex items-center justify-between gap-2 rounded px-1.5 py-1.5 text-xs transition-colors hover:bg-hover"
                  >
                    <span className="truncate font-mono text-fg">{svc.name}</span>
                    <PhaseText phase={svc.phase} className="text-2xs" />
                  </AppLink>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-line-subtle pt-2 text-xs text-fg-tertiary">{t("overview.services.allGood")}</p>
          )}
        </div>
      )}
    </PanelFrame>
  );
}
