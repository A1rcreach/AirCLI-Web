import { useI18n } from "../../i18n/i18n-context";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { PerformanceSettingsPanel } from "../../settings/PerformanceSettingsPanel";

/** 本机性能与诊断一级页面（/account/performance）。 */
export function AccountPerformancePage() {
  const { t } = useI18n();
  const title = t("settings.perf.title");

  return (
    <ScrollRegion label={title} id="main-scroll" restorationId="account.performance">
      <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6 animate-view-in narrow:px-8 narrow:pt-8">
        <p className="type-overline mb-2">{t("nav.account.group.security")}</p>
        <h1 className="type-headline mb-6 text-fg">{title}</h1>
        <PerformanceSettingsPanel />
      </div>
    </ScrollRegion>
  );
}
