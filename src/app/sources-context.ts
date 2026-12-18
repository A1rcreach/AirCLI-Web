import { createContext, useContext } from "react";
import type { AppSources } from "./sources";

export const AppSourcesContext = createContext<AppSources | null>(null);

/** 唯一的数据源容器：取代过去 10 个模块专属的 *-source-context.ts。 */
export function useSources(): AppSources {
  const ctx = useContext(AppSourcesContext);
  if (!ctx) throw new Error("useSources must be used within AppProviders");
  return ctx;
}
