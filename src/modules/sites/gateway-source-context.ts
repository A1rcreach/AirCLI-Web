import { createContext, useContext } from "react";
import type { GatewaySource } from "./source";

/** 网关数据源经应用装配点注入。 */
export const GatewaySourceContext = createContext<GatewaySource | null>(null);

export function useGatewaySource(): GatewaySource {
  const source = useContext(GatewaySourceContext);
  if (!source) throw new Error("缺少网关数据源（AppProviders 注入）");
  return source;
}
