import { BellRing } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { useNow } from "../../primitive/time";
import { AppLink, useCurrentHostId } from "../../routing";
import { useHostQuery, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useMetricLabel } from "./labels";
import { sortAlerts } from "./model";
import { ruleText, type FiringAlert } from "./series";

/**
 * 正在触发的告警（发现页的告警视图，service.monitor.alerts）：告警评估与页面读同一个查询层；
 * 规则写在各服务的监视配置里（概况 → 监视配置），这里只列出此刻越线的，点服务进它的资源页看曲线。
 * monitor.alert 事件（触发与恢复）由 EventQueryBridge 自动刷新。
 */
export function AlertsView() {
  const { t } = useI18n();
  const source = useSources().monitor;
  const alerts = useHostQuery((n) => queryKeys.host.monitoring.alerts(n), (signal) => source.alerts(signal));
  return (
    <section aria-label={t("monitor.view.alerts")} className="flex flex-col gap-3">
      <p className="max-w-3xl text-sm text-fg-tertiary">{t("monitor.alerts.desc")}</p>
      <ResourceView resource={alerts}>{(all) => <AlertsTable rows={sortAlerts(all)} />}</ResourceView>
    </section>
  );
}

function AlertsTable({ rows }: { rows: readonly FiringAlert[] }) {
  const { t, format } = useI18n();
  const hostId = useCurrentHostId();
  const now = useNow();
  const metricLabel = useMetricLabel();
  const columns: Column<FiringAlert>[] = [
    {
      key: "service",
      header: t("monitor.col.service"),
      priority: "primary",
      cell: (a) => (
        <AppLink to="/hosts/$hostId/services/$name/metrics" params={{ hostId, name: a.service }} className="inline-flex items-center gap-2 font-mono text-xs text-fg hover:text-accent-fg">
          <BellRing aria-hidden className="size-3.5 shrink-0 text-state-warning" />
          {a.service}
        </AppLink>
      ),
    },
    { key: "metric", header: t("monitor.col.metric"), cell: (a) => <span className="text-fg-secondary">{metricLabel(a.rule.metric)}</span> },
    { key: "rule", header: t("monitor.col.rule"), cell: (a) => <span className="font-mono text-xs text-fg-secondary">{ruleText(a.rule)}</span> },
    { key: "measure", header: t("monitor.col.measure"), cell: (a) => <span className="font-mono text-xs text-fg">{String(Math.round(a.measure * 1000) / 1000)}</span> },
    { key: "since", header: t("monitor.col.since"), cell: (a) => <Badge tone="warning" dot live>{t("monitor.alerts.since", { when: format.relative(a.since, now) })}</Badge> },
  ];
  return <DataTable label={t("monitor.view.alerts")} columns={columns} rows={rows} rowKey={(a) => a.service + ":" + ruleText(a.rule)} empty={t("monitor.alerts.empty")} />;
}
