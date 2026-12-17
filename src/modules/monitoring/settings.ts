import type { SettingHint } from "../../settings";

// Docker 自动发现的展示提示（discovery.docker.*）：只有控件与格式，文案来自目录
export const discoverySettingHints = [
  { key: "discovery.docker.mode", control: "segmented" },
  { key: "discovery.docker.stable_seconds", control: "slider", format: "seconds" },
  { key: "discovery.docker.exclude_names", control: "patterns" },
  { key: "discovery.docker.include_stopped", control: "switch" },
  { key: "discovery.docker.gc_grace_minutes", control: "slider", format: "minutes" },
] as const satisfies readonly SettingHint[];
