import { RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { useHostQuery, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { Button } from "../../components/base/Button";
import { NodeScopeBanner } from "../../components/composite/NodeScopeBanner";
import { PageScaffold } from "../../layout/PageScaffold";
import { AlertsView } from "./AlertsView";

/** /hosts/$hostId/alerts：正在触发的服务指标告警（独立监控告警域）。 */
export function ServiceAlertsPage() {
  const { t } = useI18n();
  const source = useSources().monitor;
  const alerts = useHostQuery((n) => queryKeys.host.monitoring.alerts(n), (signal) => source.alerts(signal));
  const title = t("nav.host.alerts");

  return (
    <PageScaffold
      title={title}
      description={t("monitor.alerts.desc")}
      eyebrow={t("nav.host.group.services")}
      regionLabel={title}
      actions={
        <Button size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={alerts.reload}>
          {t("common.refresh")}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <NodeScopeBanner />
        <AlertsView alerts={alerts} />
      </div>
    </PageScaffold>
  );
}
