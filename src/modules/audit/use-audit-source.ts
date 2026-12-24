import { useSources } from "../../app/sources-context";
import type { AuditSource } from "./source";

/** audit 模块拥有的数据源：其它模块只能经本模块 public.ts 取用，不得直接穿透 useSources().audit。 */
export function useAuditSource(): AuditSource {
  return useSources().audit;
}
