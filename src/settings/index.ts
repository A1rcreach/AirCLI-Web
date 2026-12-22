/** 配置注册表唯一出口（platform.md 第 6 节）。 */
export type { SettingKey, SettingDesc, SettingValue, SettingScope, Catalog, SettingLock, SettingsSnapshot } from "./catalog";
export type { SettingHint, SettingControl, SettingFormat } from "./hints";
export type { SettingSource } from "./source";
export { SettingRejected } from "./source";
export { resolveSetting, validateSetting, type Resolved, type SettingOrigin } from "./resolve";
export { SettingsProvider, SettingsSync } from "./SettingsProvider";
export { useResolvedSetting, useSettingValue, useSetSetting, useSettingsState } from "./settings-context";
export { createControlSettingSource, currentUiLocale } from "./control-source";
export { readSettingsCache } from "./cache";
