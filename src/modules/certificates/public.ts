/** 证书模块对外唯一出口。 */
export { expiryTier, type ExpiryTier } from "./model";

/** 跨模块取用本模块数据源的唯一入口（模块内部仍可直接 useSources()）。 */
export { useCertsSource } from "./use-certs-source";
