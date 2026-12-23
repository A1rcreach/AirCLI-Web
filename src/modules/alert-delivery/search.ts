export const ALERT_DELIVERY_TABS = ["deliveries", "channels", "routes", "policies"] as const;
export type AlertDeliveryTab = (typeof ALERT_DELIVERY_TABS)[number];

export interface AlertDeliverySearch {
  readonly tab: AlertDeliveryTab;
}

export function parseAlertDeliverySearch(raw: Record<string, unknown>): AlertDeliverySearch {
  const tab = typeof raw.tab === "string" && (ALERT_DELIVERY_TABS as readonly string[]).includes(raw.tab)
    ? (raw.tab as AlertDeliveryTab)
    : "deliveries";
  return { tab };
}
