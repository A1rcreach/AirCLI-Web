import { includesLiteral } from "../../primitive/includes-literal";
export const ALERT_DELIVERY_TABS = ["deliveries", "channels", "routes", "policies"] as const;
export type AlertDeliveryTab = (typeof ALERT_DELIVERY_TABS)[number];

export interface AlertDeliverySearch {
  readonly tab: AlertDeliveryTab;
}

export function parseAlertDeliverySearch(raw: Record<string, unknown>): AlertDeliverySearch {
  const tab = includesLiteral(ALERT_DELIVERY_TABS, raw.tab)
    ? raw.tab
    : "deliveries";
  return { tab };
}
