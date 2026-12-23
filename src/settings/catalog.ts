import { includesLiteral } from "../primitive/includes-literal";
/**
 * 配置目录的前端类型。目录（键、作用范围、类型、范围、默认值、类别、文案）归后端，经 setting.catalog 下发。
 * SettingKey 是前端有用处的键的联合：目录里有、但前端没有任何地方用得上的键不在这里，面板不显示它们（见 platform.md 第 4 节）。
 */
export const SETTING_KEYS = [
  "ui.theme", "ui.density", "ui.font_scale", "ui.motion", "ui.locale", "ui.time_zone", "ui.time_format", "ui.time_relative",
  "ui.byte_unit",
  "ui.confirm_method", "ui.confirm_hold_ms", "ui.shortcuts_go_to", "ui.tooltip_delay_ms", "ui.toast_duration_ms", "ui.sidebar_collapsed", "ui.inspector_open",
  "service.list_width", "service.logs_tail", "service.logs_timestamps", "service.logs_wrap",
  "audit.columns", "audit.default_range", "cert.columns", "identity.columns", "gateway.columns",
  "plugin.risk_detail", "plugin.notify_events",
  "sso.oidc.rotation_grace_seconds", "identity.login.max_failures", "identity.login.lock_seconds",
  "reconcile.fallback_seconds", "cert.notice_days",
  "discovery.docker.mode", "discovery.docker.stable_seconds", "discovery.docker.exclude_names", "discovery.docker.include_stopped", "discovery.docker.gc_grace_minutes", "discovery.docker.cadence_seconds",
  "monitor.collect.default_interval_seconds", "monitor.collect.min_interval_seconds", "monitor.collect.retention_days",
  "plugin.allow_forms", "plugin.allow_popups", "plugin.allow_external_origins", "plugin.allow_inspector", "plugin.rules",
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

export type SettingScope = "account" | "system";
export type SettingKind = "int" | "bool" | "enum" | "list";
export type SettingValue = number | boolean | string | readonly string[];
export type SettingLocale = "zh-CN" | "en";

export interface SettingText {
  title: string;
  help: string;
  values?: Record<string, string>;
}

/** setting.catalog 的一项：它就是这一项的 schema。 */
export interface SettingDesc {
  key: SettingKey;
  scope: SettingScope;
  kind: SettingKind;
  default: SettingValue;
  min?: number;
  max?: number;
  step?: number;
  values?: readonly string[];
  /** list 项：每个元素必须整串匹配的正则（后端的 Pattern） */
  pattern?: string;
  maxItems?: number;
  category: string;
  order: number;
  security: boolean;
  lockable: boolean;
  floor: boolean;
  public: boolean;
  text: Record<SettingLocale, SettingText>;
}

export interface Catalog {
  digest: string;
  items: readonly SettingDesc[];
  categories: Record<string, Record<SettingLocale, string>>;
}

/** 管理员对 account 项的锁定（setting.lock.* 管理的一行）。 */
export interface SettingLock {
  lock?: SettingValue;
  floor?: number;
  updatedBy: string;
  /** Unix 秒 */
  updatedAt: number;
}

/** setting.show 的结果。 */
export interface SettingsSnapshot {
  account: string;
  catalogDigest: string;
  revision: number;
  values: Partial<Record<SettingKey, SettingValue>>;
  locks: Partial<Record<SettingKey, SettingLock>>;
  /** 只有管理员能拿到的 system 项值（setting.system.show）；非管理员只有 Public 的那几项 */
  systemValues: Partial<Record<SettingKey, SettingValue>>;
}

export function isSettingKey(value: string): value is SettingKey {
  return includesLiteral(SETTING_KEYS, value);
}
