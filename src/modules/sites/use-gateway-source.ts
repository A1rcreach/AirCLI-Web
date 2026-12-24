import { useSources } from "../../app/sources-context";
import type { GatewaySource } from "./source";

/** sites 模块拥有的数据源：其它模块只能经本模块 public.ts 取用，不得直接穿透 useSources().gateway。 */
export function useGatewaySource(): GatewaySource {
  return useSources().gateway;
}
