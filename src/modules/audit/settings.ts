import type { SettingHint } from "../../settings";

// 审计模块的展示提示：列的显示与顺序
export const auditSettingHints = [{ key: "audit.columns", control: "ordered-checklist" }] as const satisfies readonly SettingHint[];
