import { clsx } from "clsx";
import * as m from "motion/react-m";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { SPRING_SNAPPY } from "../../primitive/motion";
import { ALERT_DELIVERY_TABS, type AlertDeliveryTab } from "./search";
import { DeliveriesTab } from "./DeliveriesTab";
import { ChannelsTab } from "./ChannelsTab";
import { RoutesTab } from "./RoutesTab";
import { PoliciesTab } from "./PoliciesTab";

const TAB_LABEL_KEY = {
  deliveries: "alertDelivery.tab.deliveries",
  channels: "alertDelivery.tab.channels",
  routes: "alertDelivery.tab.routes",
  policies: "alertDelivery.tab.policies",
} as const satisfies Record<AlertDeliveryTab, Parameters<ReturnType<typeof useI18n>["t"]>[0]>;

export interface AlertDeliveryPageProps {
  readonly tab: AlertDeliveryTab;
  readonly onTabChange: (tab: AlertDeliveryTab) => void;
}

/** /governance/alert-delivery：通知与告警外送平台治理页（4 标签页）。 */
export function AlertDeliveryPage({ tab, onTabChange }: AlertDeliveryPageProps) {
  const { t } = useI18n();
  const title = t("module.alertDelivery");

  return (
    <PageScaffold title={title} description={t("module.alertDelivery.desc")} regionLabel={title}>
      <div className="flex flex-col gap-4">
        <div
          role="tablist"
          aria-label={t("alertDelivery.tabs.aria")}
          className="inline-flex flex-wrap items-center gap-1 self-start rounded-lg border border-line-subtle bg-page/70 p-1"
        >
          {ALERT_DELIVERY_TABS.map((id) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(id)}
                className={clsx(
                  "relative rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-fast",
                  active ? "text-fg" : "text-fg-tertiary hover:text-fg",
                )}
              >
                {active ? (
                  <m.span
                    layoutId="alert-delivery-tab-pill"
                    transition={SPRING_SNAPPY}
                    aria-hidden
                    className="absolute inset-0 rounded-md bg-raised shadow-raised"
                  />
                ) : null}
                <span className="relative z-10">{t(TAB_LABEL_KEY[id])}</span>
              </button>
            );
          })}
        </div>

        <div role="tabpanel">
          {tab === "deliveries" ? <DeliveriesTab /> : null}
          {tab === "channels" ? <ChannelsTab /> : null}
          {tab === "routes" ? <RoutesTab /> : null}
          {tab === "policies" ? <PoliciesTab /> : null}
        </div>
      </div>
    </PageScaffold>
  );
}
