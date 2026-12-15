import { createContext, useContext } from "react";
import type { AuditSource } from "./source";

/** 审计数据源经应用装配点注入。 */
export const AuditSourceContext = createContext<AuditSource | null>(null);

export function useAuditSource(): AuditSource {
  const source = useContext(AuditSourceContext);
  if (!source) throw new Error("缺少审计数据源（AppProviders 注入）");
  return source;
}
