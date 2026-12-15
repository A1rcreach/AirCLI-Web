import type { Catalog, SettingDesc, SettingKey, SettingsSnapshot, SettingValue } from "./catalog";
import { readSettingsCache, writeSettingsCache } from "./cache";
import { resolveSetting, type Resolved } from "./resolve";
import type { SettingSource } from "./source";

export type SettingsStatus = "empty" | "cached" | "live" | "offline";

export interface SettingsState {
  status: SettingsStatus;
  catalog?: Catalog;
  snapshot?: SettingsSnapshot;
}

/**
 * 设置的状态容器（与 React 无关，可单独测试）：先用本地缓存渲染，再与服务端校对，以服务端为准；
 * 修改乐观更新，失败回滚；只有一个缓存键。
 */
export class SettingsStore {
  private state: SettingsState = { status: "empty" };
  private readonly listeners = new Set<() => void>();
  private readonly source: SettingSource;
  private readonly storage: Storage | undefined;

  constructor(source: SettingSource, storage: Storage | undefined) {
    this.source = source;
    this.storage = storage;
    const cached = readSettingsCache(storage);
    if (cached) this.state = { status: "cached", catalog: cached.catalog, snapshot: cached.snapshot };
  }

  getState = (): SettingsState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private commit(next: SettingsState) {
    this.state = next;
    if (next.catalog && next.snapshot && next.status === "live") writeSettingsCache(this.storage, { catalog: next.catalog, snapshot: next.snapshot });
    for (const l of this.listeners) l();
  }

  /** 并行请求目录与当前值；账号与缓存不同则丢弃缓存。失败时保留缓存值并进入离线。 */
  async reconcile(): Promise<void> {
    try {
      const [cat, snapshot] = await Promise.all([this.source.catalog(this.state.catalog?.digest), this.source.show()]);
      const catalog = cat.unchanged ? this.state.catalog : cat.catalog;
      if (!catalog) throw new Error("目录未变但本地没有目录");
      this.commit({ status: "live", catalog, snapshot });
    } catch {
      this.commit({ ...this.state, status: "offline" });
    }
  }

  desc(key: SettingKey): SettingDesc | undefined {
    return this.state.catalog?.items.find((d) => d.key === key);
  }

  resolve(key: SettingKey): Resolved | undefined {
    const desc = this.desc(key);
    if (!desc) return undefined;
    const s = this.state.snapshot;
    return resolveSetting(desc, { account: s?.values[key], system: s?.systemValues[key], limit: s?.locks[key] });
  }

  /** account 项走 setting.set（自助操作），system 项走 setting.system.set。乐观更新，失败回滚并把错误交给调用方显示。 */
  async set(key: SettingKey, value: SettingValue): Promise<void> {
    const desc = this.desc(key);
    const before = this.state;
    if (!desc || !before.snapshot) throw new Error(`未知配置项 ${key}`);
    const field = desc.scope === "account" ? "values" : "systemValues";
    this.commit({ ...before, snapshot: { ...before.snapshot, [field]: { ...before.snapshot[field], [key]: value } } });
    try {
      const snapshot = desc.scope === "account" ? await this.source.set(key, value) : await this.source.setSystem(key, value);
      this.commit({ ...this.state, status: "live", snapshot });
    } catch (error) {
      this.commit(before);
      throw error;
    }
  }

  async reset(keys: readonly SettingKey[]): Promise<void> {
    const snapshot = await this.source.reset(keys);
    this.commit({ ...this.state, status: "live", snapshot });
  }
}
