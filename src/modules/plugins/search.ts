/** /plugins 的搜索参数：?plugin=<id>&tab=permissions|versions|history；非法值按默认处理。 */
export type PluginTab = "permissions" | "versions" | "history";

export interface PluginsSearch {
  plugin?: string;
  tab?: PluginTab;
}

export function parsePluginsSearch(raw: Record<string, unknown>): PluginsSearch {
  const out: PluginsSearch = {};
  if (typeof raw.plugin === "string" && raw.plugin) out.plugin = raw.plugin;
  if (raw.tab === "permissions" || raw.tab === "versions" || raw.tab === "history") out.tab = raw.tab;
  return out;
}
