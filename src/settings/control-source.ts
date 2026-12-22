import { ControlError, type ControlTransport, type OpName } from "../control";
import { isSettingKey, type Catalog, type SettingDesc, type SettingKey, type SettingLocale, type SettingLock, type SettingsSnapshot, type SettingValue } from "./catalog";
import { renderBackendText } from "../i18n/backend-text";
import { detectLocale, isLocale, type Locale } from "../i18n/locale";
import { appearancePrefsStore } from "../theme/appearance-prefs";
import { readSettingsCache } from "./cache";
import { SettingRejected, type SettingSource } from "./source";

/** 与界面 ui.locale 同一条规则：已选语言优先，auto 再按浏览器；设置尚未生效时跟外观偏好。 */
export function currentUiLocale(): Locale {
  const cached = readSettingsCache()?.snapshot.values["ui.locale"];
  if (isLocale(cached)) return cached;
  if (cached === "auto") return detectLocale(globalThis.navigator?.languages ?? []);
  const appearance = appearancePrefsStore.get().locale;
  if (isLocale(appearance)) return appearance;
  return detectLocale(globalThis.navigator?.languages ?? []);
}

/** setting.* 的线上形状（后端 api/setting.go，044f1de）。 */
interface WireText { title: string; help: string; values?: Record<string, string> }
interface WireDesc {
  key: string; scope: "account" | "system"; kind: SettingDesc["kind"]; default: SettingValue;
  min?: number; max?: number; step?: number; values?: string[]; pattern?: string; max_items?: number;
  category: string; order: number; security: boolean; lockable: boolean; floor: boolean; public: boolean;
  text: Record<SettingLocale, WireText>;
}
interface WireCatalog { digest: string; unchanged: boolean; items?: WireDesc[]; categories?: Catalog["categories"] }
interface WireLock { lock?: SettingValue; floor?: number; updated_by: string; updated_at: number }
interface WireShow { account: string; catalog_digest: string; revision: number; values: Record<string, SettingValue>; locks: Record<string, WireLock>; system_effective: Record<string, SettingValue> }
interface WireSystemShow { items: { key: string; current: SettingValue }[] }

const known = <V,>(rec: Record<string, V>): Partial<Record<SettingKey, V>> => Object.fromEntries(Object.entries(rec).filter(([k]) => isSettingKey(k))) as Partial<Record<SettingKey, V>>;

function toDesc(w: WireDesc & { key: SettingKey }): SettingDesc {
  return {
    key: w.key, scope: w.scope, kind: w.kind, default: w.default, min: w.min, max: w.max, step: w.step, values: w.values, pattern: w.pattern, maxItems: w.max_items,
    category: w.category, order: w.order, security: w.security, lockable: w.lockable, floor: w.floor, public: w.public, text: w.text,
  };
}

/** ControlError → SettingRejected：未连接统一为 AIR-UNAVAILABLE，其余按后端 AIR-* 码。 */
async function rejecting<T>(locale: () => Locale, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof ControlError) {
      const detail = e.text ? renderBackendText(locale(), e.text) : e.message;
      throw new SettingRejected(e.offline ? "AIR-UNAVAILABLE" : (e.code ?? "AIR-INTERNAL"), detail);
    }
    throw e;
  }
}

/** SettingSource 的唯一实现：setting.catalog / show / set / reset / system.show / system.set / limit.set / limit.clear。 */
export function createControlSettingSource(transport: ControlTransport, locale: () => Locale = currentUiLocale): SettingSource {
  const show = () =>
    rejecting(locale, async () => {
      const [{ result: s }, system] = await Promise.all([
        transport.call<WireShow>("setting.show"),
        // 只有管理员能读全部 system 项；被拒绝时只用 setting.show 里 Public 的那几项
        transport.call<WireSystemShow>("setting.system.show").then(
          (r) => r.result,
          (e: unknown) => {
            if (e instanceof ControlError && e.status === 403) return null;
            throw e;
          },
        ),
      ]);
      const locks = Object.fromEntries(Object.entries(known(s.locks)).map(([k, p]) => [k, { lock: p?.lock, floor: p?.floor, updatedBy: p?.updated_by ?? "", updatedAt: p?.updated_at ?? 0 } satisfies SettingLock]));
      const systemValues = system ? known(Object.fromEntries(system.items.map((i) => [i.key, i.current]))) : known(s.system_effective);
      return { account: s.account, catalogDigest: s.catalog_digest, revision: s.revision, values: known(s.values), locks, systemValues } satisfies SettingsSnapshot;
    });
  const then = <T,>(op: OpName, params: unknown) => rejecting(locale, () => transport.call<T>(op, params)).then(show);
  return {
    catalog: (cachedDigest) =>
      rejecting(locale, async () => {
        const { result } = await transport.call<WireCatalog>("setting.catalog", cachedDigest ? { digest: cachedDigest } : {});
        if (result.unchanged) return { unchanged: true as const, digest: result.digest };
        const items = (result.items ?? []).filter((d): d is WireDesc & { key: SettingKey } => isSettingKey(d.key)).map(toDesc);
        return { unchanged: false as const, catalog: { digest: result.digest, items, categories: result.categories ?? {} } };
      }),
    show,
    set: (key, value) => then("setting.set", { key, value }),
    reset: (keys) => then("setting.reset", { keys }),
    setSystem: (key, value) => then("setting.system.set", { key, value }),
    setLock: (key, limit) => then("setting.lock.set", { key, ...limit }),
    clearLock: (key) => then("setting.lock.clear", { key }),
  };
}
