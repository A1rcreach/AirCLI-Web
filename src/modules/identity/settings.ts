import type { SettingHint } from "../../settings";

// 身份模块的展示提示：账号表的列与顺序
export const ACCOUNT_COLUMNS: readonly string[] = ["name", "roles", "host", "totp", "disabled", "locked_until", "created_at"];
export const identitySettingHints = [{ key: "identity.columns", control: "ordered-checklist" }] as const satisfies readonly SettingHint[];
