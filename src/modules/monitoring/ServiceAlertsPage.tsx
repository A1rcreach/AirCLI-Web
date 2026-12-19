import { RefreshCw } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useI18n } from "../../i18n/i18n-context";
import { queryMatchers } from "../../api";
import { Button } from "../../components/base/Button";
import { NodeScopeBanner } from "../../components/composite/NodeScopeBanner";
import { PageScaffold } from "../../layout/PageScaffold";
import { AlertsView } from "./AlertsView";

/** /hosts/$hostId/alerts：正在触发的服务指标告警（独立监控告警域）。 */
export function ServiceAlertsPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const title = t("nav.host.alerts");

  return (
    <PageScaffold
      title={title}
      description={t("monitor.alerts.desc")}
      eyebrow={t("nav.host.group.services")}
      regionLabel={title}
      actions={
        <Button
          size="sm"
          icon={<RefreshCw aria-hidden className="size-3.5" />}
          onClick={() => void qc.invalidateQueries({ predicate: queryMatchers.hostMonitoring })}
        >
          {t("common.refresh")}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <NodeScopeBanner />
        <AlertsView />
      </div>
    </PageScaffold>
  );
}
