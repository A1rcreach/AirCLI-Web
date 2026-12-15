import type { SettingHint } from "../../settings";

// 证书模块的展示提示：站点证书表的列与顺序
export const CERT_COLUMNS: readonly string[] = ["name", "domains", "source", "issuer", "not_after"];
export const certSettingHints = [{ key: "cert.columns", control: "ordered-checklist" }] as const satisfies readonly SettingHint[];
