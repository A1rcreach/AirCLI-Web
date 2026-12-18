import { ScrollRegion } from "../../layout/ScrollRegion";
import { useI18n } from "../../i18n/i18n-context";
import { MonitorConfigPanel } from "./MonitorConfigPanel";

export function ServiceMonitoringPage() {
  const { t } = useI18n();
  return (
    <ScrollRegion label={t("services.tab.monitoring")} id="main-scroll">
      <div className="mx-auto w-full max-w-4xl px-5 py-6 narrow:px-8">
        <MonitorConfigPanel />
      </div>
    </ScrollRegion>
  );
}
