import { type ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { MetricFlow, MetricIcon } from "../../components/visual";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { AppLink, type RouteParams, type RoutePath, type RouteSearch } from "../../navigation";
import { LOCAL_HOST_ID } from "../../primitive/local-host";
import { Card } from "../../components/base/Card";

function KpiTile({
  to,
  params,
  search,
  icon,
  label,
  value,
  sub,
  tone,
}: {
  to: RoutePath;
  params?: RouteParams;
  search?: RouteSearch;
  icon: ReactNode;
  label: string;
  value: ReactNode;
  sub: string;
  tone: "success" | "warning" | "danger" | "neutral";
}) {
  const dotClass =
    tone === "success"
      ? "bg-state-success"
      : tone === "warning"
        ? "bg-state-warning"
        : tone === "danger"
          ? "bg-state-danger"
          : "bg-fg-disabled";
  return (
    <AppLink to={to} params={params} search={search} className="group block min-w-0 focus-visible:outline-none">
      <Card className="flex h-full flex-col gap-1.5 px-3.5 py-3 transition-colors duration-fast group-hover:border-accent-fg/40">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-secondary">
            {icon}
            {label}
          </span>
          <span aria-hidden className={clsx("size-1.5 rounded-full", dotClass)} />
        </div>
        <div className="font-mono text-2xl leading-tight font-semibold tracking-tight text-fg tabular-nums">
          {value}
        </div>
        <div className="flex items-center justify-between gap-2 text-2xs text-fg-tertiary">
          <span className="truncate">{sub}</span>
          <ArrowUpRight
            aria-hidden
            className="size-3 shrink-0 text-fg-disabled transition-colors group-hover:text-accent-fg"
          />
        </div>
      </Card>
    </AppLink>
  );
}
import type { DashboardData } from "./use-dashboard-data";

export interface KpiStripProps {
  kpi: DashboardData["kpi"];
  nodesAllowed: boolean;
  servicesAllowed: boolean;
  certsAllowed: boolean;
}

/** 核心 KPI 实时条：节点、服务、证书、告警四张可跳转指标卡 */
export function KpiStrip({ kpi, nodesAllowed, servicesAllowed, certsAllowed }: KpiStripProps) {
  const { t } = useI18n();
  return (
    <>
          {/* 核心 KPI 实时条 */}
          <section
            aria-label={t("dashboard.kpi.strip")}
            data-dashboard-kpi=""
            className="grid grid-cols-1 gap-3 narrow:grid-cols-2 inspector:grid-cols-4"
          >
            <KpiTile
              to="/governance/enroll"
              icon={<MetricIcon kind="hosts" tinted size="xs" />}
              label={t("dashboard.kpi.nodes")}
              value={
                nodesAllowed ? (
                  <>
                    <MetricFlow value={kpi.onlineNodes} />
                    <span className="text-sm font-normal text-fg-tertiary"> / {kpi.totalNodes}</span>
                  </>
                ) : (
                  "—"
                )
              }
              sub={
                kpi.avgCpu !== null
                  ? t("dashboard.kpi.avgCpu", { pct: kpi.avgCpu.toFixed(1) })
                  : t("dashboard.kpi.nodesHint")
              }
              tone={kpi.totalNodes > 0 && kpi.onlineNodes === kpi.totalNodes ? "success" : kpi.onlineNodes === 0 && kpi.totalNodes > 0 ? "danger" : "neutral"}
            />
            <KpiTile
              to="/hosts/$hostId/services"
        params={{ hostId: LOCAL_HOST_ID }}
              icon={<MetricIcon kind="services" tinted size="xs" />}
              label={t("dashboard.kpi.services")}
              value={
                servicesAllowed ? (
                  <>
                    <MetricFlow value={kpi.runningServices} />
                    <span className="text-sm font-normal text-fg-tertiary"> / {kpi.totalServices}</span>
                  </>
                ) : (
                  "—"
                )
              }
              sub={
                kpi.attentionServices > 0
                  ? t("dashboard.kpi.servicesAttention", { n: kpi.attentionServices })
                  : t("dashboard.kpi.servicesHealthy")
              }
              tone={kpi.attentionServices > 0 ? "danger" : "success"}
            />
            <KpiTile
              to="/hosts/$hostId/certificates"
        params={{ hostId: LOCAL_HOST_ID }}
              search={{ expiring: 30 }}
              icon={<MetricIcon kind="certificates" tinted size="xs" />}
              label={t("dashboard.kpi.certs")}
              value={
                certsAllowed ? (
                  <>
                    <MetricFlow value={kpi.validCerts} />
                    <span className="text-sm font-normal text-fg-tertiary"> / {kpi.totalCerts}</span>
                  </>
                ) : (
                  "—"
                )
              }
              sub={
                kpi.expiringCerts > 0
                  ? t("dashboard.kpi.certsExpiring", { n: kpi.expiringCerts })
                  : t("dashboard.kpi.certsAllGood")
              }
              tone={kpi.expiringCerts > 0 ? "warning" : "success"}
            />
            <KpiTile
              to="/notifications"
              icon={<MetricIcon kind="alerts" tinted size="xs" />}
              label={t("dashboard.kpi.alerts")}
              value={<MetricFlow value={kpi.activeAlerts} />}
              sub={t("dashboard.kpi.alertsBreakdown", { findings: kpi.openFindings, unread: kpi.unreadNotifs })}
              tone={kpi.activeAlerts > 0 ? "warning" : "success"}
            />
          </section>

    </>
  );
}
