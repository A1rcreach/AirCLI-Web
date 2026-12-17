import type { SettingHint } from "../../settings";

// 发现与监控的展示提示：只有控件与格式，文案来自目录（setting.catalog）
// Docker 自动登记源（discovery.docker.*）：模式、多久看一次（cadence）、稳定窗口、排除名单、是否登记已停止的、清理宽限
// 指标采集的上下限（monitor.collect.*）：服务不指定时的间隔与保留期、任何服务的最快间隔
export const monitoringSettingHints = [
  { key: "discovery.docker.mode", control: "segmented" },
  { key: "discovery.docker.cadence_seconds", control: "slider", format: "seconds" },
  { key: "discovery.docker.stable_seconds", control: "slider", format: "seconds" },
  { key: "discovery.docker.exclude_names", control: "patterns" },
  { key: "discovery.docker.include_stopped", control: "switch" },
  { key: "discovery.docker.gc_grace_minutes", control: "slider", format: "minutes" },
  { key: "monitor.collect.default_interval_seconds", control: "slider", format: "seconds" },
  { key: "monitor.collect.min_interval_seconds", control: "slider", format: "seconds" },
  { key: "monitor.collect.retention_days", control: "slider" },
] as const satisfies readonly SettingHint[];
