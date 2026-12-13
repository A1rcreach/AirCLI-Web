import type { SettingHint } from "../../settings";

// 只有展示提示：没有文案、没有组件；键写错编译不过
export const pluginSettingHints = [
  { key: "plugin.allow_forms", control: "switch" },
  { key: "plugin.allow_popups", control: "switch" },
  { key: "plugin.allow_external_origins", control: "switch" },
  { key: "plugin.allow_inspector", control: "switch" },
  { key: "plugin.rules", control: "rules" },
  { key: "plugin.risk_detail", control: "segmented" },
  { key: "plugin.notify_events", control: "checklist" },
] as const satisfies readonly SettingHint[];
