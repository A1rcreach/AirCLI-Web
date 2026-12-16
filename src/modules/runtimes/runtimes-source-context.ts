import { createContext, useContext } from "react";
import type { RuntimesSource } from "./source";

/** 运行时数据源经应用装配点注入。 */
export const RuntimesSourceContext = createContext<RuntimesSource | null>(null);

export function useRuntimesSource(): RuntimesSource {
  const source = useContext(RuntimesSourceContext);
  if (!source) throw new Error("缺少运行时数据源（AppProviders 注入）");
  return source;
}
