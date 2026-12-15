import type { Catalog, SettingKey, SettingLock, SettingsSnapshot, SettingValue } from "./catalog";

/**
 * 设置的数据源：唯一实现是 createControlSettingSource（setting.* op）；测试用 settings/testing 的替身。
 * 设置模块其余代码不知道数据从哪来。
 */
export interface SettingSource {
  catalog(cachedDigest?: string): Promise<{ unchanged: true; digest: string } | { unchanged: false; catalog: Catalog }>;
  show(): Promise<SettingsSnapshot>;
  set(key: SettingKey, value: SettingValue): Promise<SettingsSnapshot>;
  reset(keys: readonly SettingKey[]): Promise<SettingsSnapshot>;
  setSystem(key: SettingKey, value: SettingValue): Promise<SettingsSnapshot>;
  setLock(key: SettingKey, limit: Pick<SettingLock, "lock" | "floor">): Promise<SettingsSnapshot>;
  clearLock(key: SettingKey): Promise<SettingsSnapshot>;
}

/** 服务端拒绝（AIR-* 码 + 详情），界面按码翻译。 */
export class SettingRejected extends Error {
  readonly code: string;
  constructor(code: string, detail: string) {
    super(detail);
    this.code = code;
  }
}
