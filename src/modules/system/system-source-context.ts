import { createContext, useContext } from "react";
import type { SystemSource } from "./source";

/** 系统信息数据源经应用装配点注入。 */
export const SystemSourceContext = createContext<SystemSource | null>(null);

export function useSystemSource(): SystemSource {
  const source = useContext(SystemSourceContext);
  if (!source) throw new Error("缺少系统信息数据源（AppProviders 注入）");
  return source;
}
