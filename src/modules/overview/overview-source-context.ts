import { createContext, useContext } from "react";
import type { OverviewSource } from "./source";

/** 总览自己的数据源（system.health）；其余卡片用各模块自己的数据源。 */
export const OverviewSourceContext = createContext<OverviewSource | null>(null);

export function useOverviewSource(): OverviewSource {
  const source = useContext(OverviewSourceContext);
  if (!source) throw new Error("缺少总览数据源（AppProviders 注入）");
  return source;
}
