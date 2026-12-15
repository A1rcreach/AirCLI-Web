import { CtlError, type CtlTransport } from "../ctl";
import { isSettingKey, type Catalog, type SettingDesc, type SettingKey, type SettingLocale, type SettingPolicy, type SettingsSnapshot, type SettingValue } from "./catalog";
import { SettingRejected, type SettingSource } from "./source";

/** setting.* 的线上形状（后端 api/setting.go，044f1de）。 */
interface WireText { title: string; help: string; values?: Record<string, string> }
interface WireDesc {
  key: string; scope: "user" | "system"; kind: SettingDesc["kind"]; default: SettingValue;
  min?: number; max?: number; step?: number; values?: string[]; pattern?: string; max_items?: number;
  category: string; order: number; security: boolean; lockable: boolean; floor: boolean; public: boolean;
  text: Record<SettingLocale, WireText>;
}
interface WireCatalog { digest: string; unchanged: boolean; items?: WireDesc[]; categories?: Catalog["categories"] }
interface WirePolicy { lock?: SettingValue; floor?: number; updated_by: string; updated_at: number }
interface WireShow { account: string; catalog_digest: string; revision: number; values: Record<string, SettingValue>; policies: Record<string, WirePolicy>; system_effective: Record<string, SettingValue> }
interface WireSystemShow { items: { key: string; current: SettingValue }[] }

const known = <V,>(rec: Record<string, V>): Partial<Record<SettingKey, V>> => Object.fromEntries(Object.entries(rec).filter(([k]) => isSettingKey(k))) as Partial<Record<SettingKey, V>>;

function toDesc(w: WireDesc & { key: SettingKey }): SettingDesc {
  return {
    key: w.key, scope: w.scope, kind: w.kind, default: w.default, min: w.min, max: w.max, step: w.step, values: w.values, pattern: w.pattern, maxItems: w.max_items,
    category: w.category, order: w.order, security: w.security, lockable: w.lockable, floor: w.floor, public: w.public, text: w.text,
  };
}

/** CtlError → SettingRejected：未连接统一为 AIR-UNAVAILABLE，其余按后端 AIR-* 码。 */
async function rejecting<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof CtlError) throw new SettingRejected(e.offline ? "AIR-UNAVAILABLE" : (e.code ?? "AIR-INTERNAL"), e.message);
    throw e;
  }
}

/** SettingSource 的唯一实现：setting.catalog / show / set / reset / system.show / system.set / policy.set / policy.clear。 */
export function createCtlSettingSource(transport: CtlTransport): SettingSource {
  const show = () =>
    rejecting(async () => {
      const [{ result: s }, system] = await Promise.all([
        transport.call<WireShow>("setting.show"),
        // 只有管理员能读全部 system 项；被拒绝时只用 setting.show 里 Public 的那几项
        transport.call<WireSystemShow>("setting.system.show").then(
          (r) => r.result,
          (e: unknown) => {
            if (e instanceof CtlError && e.status === 403) return null;
            throw e;
          },
        ),
      ]);
      const policies = Object.fromEntries(Object.entries(known(s.policies)).map(([k, p]) => [k, { lock: p?.lock, floor: p?.floor, updatedBy: p?.updated_by ?? "", updatedAt: p?.updated_at ?? 0 } satisfies SettingPolicy]));
      const systemValues = system ? known(Object.fromEntries(system.items.map((i) => [i.key, i.current]))) : known(s.system_effective);
      return { account: s.account, catalogDigest: s.catalog_digest, revision: s.revision, values: known(s.values), policies, systemValues } satisfies SettingsSnapshot;
    });
  const then = <T,>(op: string, params: unknown) => rejecting(() => transport.call<T>(op, params)).then(show);
  return {
    catalog: (cachedDigest) =>
      rejecting(async () => {
        const { result } = await transport.call<WireCatalog>("setting.catalog", cachedDigest ? { digest: cachedDigest } : {});
        if (result.unchanged) return { unchanged: true as const, digest: result.digest };
        const items = (result.items ?? []).filter((d): d is WireDesc & { key: SettingKey } => isSettingKey(d.key)).map(toDesc);
        return { unchanged: false as const, catalog: { digest: result.digest, items, categories: result.categories ?? {} } };
      }),
    show,
    set: (key, value) => then("setting.set", { key, value }),
    reset: (keys) => then("setting.reset", { keys }),
    setSystem: (key, value) => then("setting.system.set", { key, value }),
    setPolicy: (key, policy) => then("setting.policy.set", { key, ...policy }),
    clearPolicy: (key) => then("setting.policy.clear", { key }),
  };
}
