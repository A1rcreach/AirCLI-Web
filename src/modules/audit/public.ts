/** 审计模块对外唯一出口：其它模块只能经此引用审计能力。 */
export { pairRequests, requestResult, type RequestResult } from "./model";
export { ResultBadge } from "./labels";
export type { DecisionRecord } from "./source";

/** 跨模块取用本模块数据源的唯一入口（模块内部仍可直接 useSources()）。 */
export { useAuditSource } from "./use-audit-source";
