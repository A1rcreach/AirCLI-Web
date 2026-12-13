import type { SettingHint } from "../../settings";

// 界面偏好的展示提示（ui.* 项由设置模块自己登记）
export const interfaceSettingHints = [
  { key: "ui.confirm_method", control: "segmented" },
  { key: "ui.confirm_hold_ms", control: "slider", format: "milliseconds-as-seconds" },
  { key: "ui.tooltip_delay_ms", format: "milliseconds-as-seconds" },
  { key: "ui.toast_duration_ms", format: "milliseconds-as-seconds" },
  { key: "ui.font_scale", format: "percent" },
  { key: "service.list_width", format: "pixels" },
] as const satisfies readonly SettingHint[];
