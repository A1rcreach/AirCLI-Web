import type { SettingHint } from "../../settings";

// 站点模块的展示提示：站点表的列与顺序
export const SITE_COLUMNS: readonly string[] = ["name", "domain", "upstream", "cert"];
export const siteSettingHints = [{ key: "gateway.columns", control: "ordered-checklist" }] as const satisfies readonly SettingHint[];
