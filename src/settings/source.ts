import type { Catalog, SettingKey, SettingPolicy, SettingsSnapshot, SettingValue } from "./catalog";

/**
 * 设置的数据源：唯一的接缝。CTL 实现调用 setting.catalog / show / set / reset / system.set / policy.*；
 * 后端 setting.* 落地前，应用与测试注入 createFakeSettingSource()。设置模块其余代码不知道数据从哪来。
 */
export interface SettingSource {
  catalog(cachedDigest?: string): Promise<{ unchanged: true; digest: string } | { unchanged: false; catalog: Catalog }>;
  show(): Promise<SettingsSnapshot>;
  set(key: SettingKey, value: SettingValue): Promise<SettingsSnapshot>;
  reset(keys: readonly SettingKey[]): Promise<SettingsSnapshot>;
  setSystem(key: SettingKey, value: SettingValue): Promise<SettingsSnapshot>;
  setPolicy(key: SettingKey, policy: Pick<SettingPolicy, "lock" | "floor">): Promise<SettingsSnapshot>;
  clearPolicy(key: SettingKey): Promise<SettingsSnapshot>;
}

/** 服务端拒绝（AIR-* 码 + 详情），界面按码翻译。 */
export class SettingRejected extends Error {
  readonly code: string;
  constructor(code: string, detail: string) {
    super(detail);
    this.code = code;
  }
}
