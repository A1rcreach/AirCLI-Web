import { createContext, useContext } from "react";
import type { PluginSource } from "./source";

/** 插件数据源经应用装配点注入；页面不自建数据源。 */
export const PluginSourceContext = createContext<PluginSource | null>(null);

export function usePluginSource(): PluginSource {
  const source = useContext(PluginSourceContext);
  if (!source) throw new Error("缺少插件数据源（AppProviders 注入）");
  return source;
}
