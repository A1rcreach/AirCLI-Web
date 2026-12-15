import { createContext, useContext } from "react";
import type { MonitorSource } from "./source";

/** 监控数据源经应用装配点注入。 */
export const MonitorSourceContext = createContext<MonitorSource | null>(null);

export function useMonitorSource(): MonitorSource {
  const source = useContext(MonitorSourceContext);
  if (!source) throw new Error("缺少监控数据源（AppProviders 注入）");
  return source;
}
