import type { SettingHint } from "../../settings";

// 证书模块的展示提示：站点证书表的列与顺序
export const CERT_COLUMNS: readonly string[] = ["name", "kind", "domains", "issuer", "not_after", "source"];
export const certSettingHints = [{ key: "cert.columns", control: "ordered-checklist" }] as const satisfies readonly SettingHint[];
