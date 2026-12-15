/** 配置注册表唯一出口（platform.md 第 6 节）。 */
export type { SettingKey, SettingDesc, SettingValue, SettingScope, Catalog, SettingLock, SettingsSnapshot } from "./catalog";
export type { SettingHint, SettingControl, SettingFormat } from "./hints";
export type { SettingSource } from "./source";
export { SettingRejected } from "./source";
export { resolveSetting, validateSetting, type Resolved, type SettingOrigin } from "./resolve";
export { SettingsProvider } from "./SettingsProvider";
export { SettingsPanel, type SettingsExtraPage } from "./SettingsPanel";
export { useResolvedSetting, useSettingValue, useSetSetting, useSettingsState } from "./settings-context";
export { createControlSettingSource } from "./control-source";
export { readSettingsCache } from "./cache";
