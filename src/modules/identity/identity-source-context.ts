import { createContext, useContext } from "react";
import type { IdentitySource } from "./source";

/** 身份数据源经应用装配点注入。 */
export const IdentitySourceContext = createContext<IdentitySource | null>(null);

export function useIdentitySource(): IdentitySource {
  const source = useContext(IdentitySourceContext);
  if (!source) throw new Error("缺少身份数据源（AppProviders 注入）");
  return source;
}
