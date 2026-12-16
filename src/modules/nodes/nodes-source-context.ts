import { createContext, useContext } from "react";
import type { NodesSource } from "./source";

/** 多节点数据源经应用装配点注入。 */
export const NodesSourceContext = createContext<NodesSource | null>(null);

export function useNodesSource(): NodesSource {
  const source = useContext(NodesSourceContext);
  if (!source) throw new Error("缺少节点数据源（AppProviders 注入）");
  return source;
}
