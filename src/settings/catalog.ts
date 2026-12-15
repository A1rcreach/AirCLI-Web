/**
 * 配置目录的前端类型。目录（键、作用范围、类型、范围、默认值、类别、文案）归后端，经 setting.catalog 下发。
 * SettingKey 是前端代码用到的键的联合：SETTING_KEYS 是后端 044f1de 的登记表已声明的键，AWAITING_SETTING_KEYS 是前端已经按决定做好、
 * 但后端目录里还没有的键（目录没有它们时，面板不显示，读取一律走调用处给的默认值）。
 */
export const SETTING_KEYS = [
  "ui.theme", "ui.density", "ui.font_scale", "ui.motion", "ui.locale", "ui.time_zone", "ui.time_format", "ui.time_relative", "ui.byte_unit",
  "ui.confirm_hold_ms", "ui.tooltip_delay_ms", "ui.toast_duration_ms", "ui.sidebar_collapsed", "ui.inspector_open",
  "notify.toast_min_severity", "notify.desktop",
  "service.columns", "service.list_width", "service.logs_tail", "service.logs_timestamps", "service.logs_wrap",
  "audit.columns", "audit.default_range", "cert.columns", "identity.columns", "gateway.columns",
  "identity.oidc.rotation_grace_seconds", "identity.login.max_failures", "identity.login.lock_seconds",
  "reconcile.fallback_seconds", "cert.notice_days",
] as const;

/** 等后端声明的键：决定 21（确认方式 hold / type）、决定 23（两键跳转）与插件模块（platform.md 第 6.6 节“声明模块：plugin”）。后端目录一有它们，从这里移到 SETTING_KEYS。 */
export const AWAITING_SETTING_KEYS = [
  "ui.confirm_method", "ui.shortcuts_go_to",
  "plugin.risk_detail", "plugin.notify_events",
  "plugin.allow_forms", "plugin.allow_popups", "plugin.allow_external_origins", "plugin.allow_inspector", "plugin.rules",
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number] | (typeof AWAITING_SETTING_KEYS)[number];

export type SettingScope = "user" | "system";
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

/** 管理员对 user 项的约束（setting_policies 一行）。 */
export interface SettingPolicy {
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
  policies: Partial<Record<SettingKey, SettingPolicy>>;
  /** 只有管理员能拿到的 system 项值（setting.system.show）；非管理员只有 Public 的那几项 */
  systemValues: Partial<Record<SettingKey, SettingValue>>;
}

export function isSettingKey(value: string): value is SettingKey {
  return (SETTING_KEYS as readonly string[]).includes(value) || isAwaitingKey(value);
}

export function isAwaitingKey(value: string): boolean {
  return (AWAITING_SETTING_KEYS as readonly string[]).includes(value);
}
