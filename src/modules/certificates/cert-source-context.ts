import { createContext, useContext } from "react";
import type { CertSource } from "./source";

/** 证书数据源经应用装配点注入。 */
export const CertSourceContext = createContext<CertSource | null>(null);

export function useCertSource(): CertSource {
  const source = useContext(CertSourceContext);
  if (!source) throw new Error("缺少证书数据源（AppProviders 注入）");
  return source;
}
