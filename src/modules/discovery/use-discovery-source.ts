import { useSources } from "../../app/sources-context";
import type { DiscoverySource } from "./source";

/** 跨模块取用主机资产发现数据源的唯一入口。 */
export function useDiscoverySource(): DiscoverySource {
  return useSources().discovery;
}
