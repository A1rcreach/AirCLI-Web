import { BellRing } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView, type ResourceState } from "../../domain-ui/composite/ResourceView";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { AppLink, useCurrentHostId } from "../../navigation";
import { useMetricLabel } from "./labels";
import { sortAlerts } from "./model";
import { ruleText, type FiringAlert } from "./series";

/**
 * 正在触发的告警（服务告警页的告警视图，service.monitor.alerts）：查询由 ServiceAlertsPage 持有，
 * 页头刷新与出错重试共用同一个查询；规则写在各服务的监视配置里（概况 → 监视配置），
 * 这里只列出此刻越线的，点服务进它的资源页看曲线。
 * monitor.alert 事件（触发与恢复）由 EventQueryBridge 自动刷新。
 */
export function AlertsView({ alerts }: { alerts: ResourceState<readonly FiringAlert[]> }) {
  const { t } = useI18n();
  return (
    <section aria-label={t("monitor.view.alerts")} className="flex flex-col gap-3">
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
    { key: "since", header: t("monitor.col.since"), cell: (a) => <Badge tone="warning" dot live>{t("monitor.alerts.since", { when: format.relative(unixSeconds(a.since), now) })}</Badge> },
  ];
  return <DataTable label={t("monitor.view.alerts")} columns={columns} rows={rows} rowKey={(a) => a.service + ":" + ruleText(a.rule)} empty={t("monitor.alerts.empty")} />;
}
