import { useSources } from "../../app/sources-context";
import type { FleetSource } from "./source";

/** 跨模块取用联邦节点数据源的唯一入口。 */
export function useFleetSource(): FleetSource {
  return useSources().fleet;
}
