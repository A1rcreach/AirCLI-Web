import { createContext, useContext } from "react";
import type { ServicesSource } from "./source";

/** 服务数据源经应用装配点注入。 */
export const ServicesSourceContext = createContext<ServicesSource | null>(null);

export function useServicesSource(): ServicesSource {
  const source = useContext(ServicesSourceContext);
  if (!source) throw new Error("缺少服务数据源（AppProviders 注入）");
  return source;
}
