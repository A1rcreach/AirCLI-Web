/** 站点模块对外唯一出口。 */
export { STATUS_POLL_MS, sandboxAbi } from "./model";
export { PhaseBadge } from "./labels";

/** 跨模块取用本模块数据源的唯一入口（模块内部仍可直接 useSources()）。 */
export { useGatewaySource } from "./use-gateway-source";
