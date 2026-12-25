import { useSources } from "../../app/sources-context";
import type { ServiceAlertsSource } from "./source";

/** 跨模块取用服务指标与告警数据源的唯一入口。 */
export function useServiceAlertsSource(): ServiceAlertsSource {
  return useSources().serviceAlerts;
}
