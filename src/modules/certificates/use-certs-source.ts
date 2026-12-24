import { useSources } from "../../app/sources-context";
import type { CertSource } from "./source";

/** certificates 模块拥有的数据源：其它模块只能经本模块 public.ts 取用，不得直接穿透 useSources().certs。 */
export function useCertsSource(): CertSource {
  return useSources().certs;
}
