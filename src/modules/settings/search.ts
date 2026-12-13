/** /settings/$category 的搜索参数：?scope=system 区分同名的系统类别；非法值按默认处理。 */
export interface SettingsSearch {
  scope?: "system";
}

export function parseSettingsSearch(raw: Record<string, unknown>): SettingsSearch {
  return raw.scope === "system" ? { scope: "system" } : {};
}
