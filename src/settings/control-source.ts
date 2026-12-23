import { ControlError, type ControlTransport, type OpCallArgs, type OpName } from "../control";
import type { SettingItem } from "../contract/contract";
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

const SETTING_KINDS = new Set<string>(["int", "bool", "enum", "list"]);

function isSettingValue(v: unknown): v is SettingValue {
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return true;
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

function knownValues(rec: Record<string, unknown> | undefined): Partial<Record<SettingKey, SettingValue>> {
  const out: Partial<Record<SettingKey, SettingValue>> = {};
  if (!rec) return out;
  for (const [k, v] of Object.entries(rec)) {
    if (isSettingKey(k) && isSettingValue(v)) out[k] = v;
  }
  return out;
}

function knownLocks(rec: Record<string, { lock?: unknown; floor?: number; updated_by: string; updated_at: number }> | undefined): Partial<Record<SettingKey, SettingLock>> {
  const out: Partial<Record<SettingKey, SettingLock>> = {};
  if (!rec) return out;
  for (const [k, p] of Object.entries(rec)) {
    if (!isSettingKey(k) || !p) continue;
    out[k] = {
      ...(isSettingValue(p.lock) ? { lock: p.lock } : {}),
      ...(p.floor !== undefined ? { floor: p.floor } : {}),
      updatedBy: p.updated_by ?? "",
      updatedAt: p.updated_at ?? 0,
    };
  }
  return out;
}

function toDesc(w: SettingItem & { key: SettingKey }): SettingDesc {
  const scope: SettingDesc["scope"] = w.scope === "system" ? "system" : "account";
  const kind: SettingDesc["kind"] = SETTING_KINDS.has(w.kind) ? (w.kind as SettingDesc["kind"]) : "enum";
  const text: Record<SettingLocale, { title: string; help: string; values?: Record<string, string> }> = {
    "zh-CN": w.text["zh-CN"] ?? { title: w.key, help: "" },
    en: w.text.en ?? { title: w.key, help: "" },
  };
  return {
    key: w.key,
    scope,
    kind,
    default: isSettingValue(w.default) ? w.default : "",
    min: w.min,
    max: w.max,
    step: w.step,
    values: w.values,
    pattern: w.pattern,
    maxItems: w.max_items,
    category: w.category,
    order: w.order,
    security: w.security,
    lockable: w.lockable,
    floor: w.floor,
    public: w.public,
    text,
  };
}

function toCategories(raw: Record<string, Record<string, string>> | undefined): Catalog["categories"] {
  const out: Record<string, Record<SettingLocale, string>> = {};
  if (!raw) return out;
  for (const [cat, labels] of Object.entries(raw)) {
    out[cat] = { "zh-CN": labels["zh-CN"] ?? cat, en: labels.en ?? cat };
  }
  return out;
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
        transport.call("setting.show"),
        // 只有管理员能读全部 system 项；被拒绝时只用 setting.show 里 Public 的那几项
        transport.call("setting.system.show").then(
          (r) => r.result,
          (e: unknown) => {
            if (e instanceof ControlError && e.status === 403) return null;
            throw e;
          },
        ),
      ]);
      const locks = knownLocks(s.locks);
      const systemValues = system ? knownValues(Object.fromEntries(system.items.map((i) => [i.key, i.current]))) : knownValues(s.system_effective);
      return { account: s.account, catalogDigest: s.catalog_digest, revision: s.revision, values: knownValues(s.values), locks, systemValues } satisfies SettingsSnapshot;
    });
  const then = <K extends OpName>(op: K, ...args: OpCallArgs<K>) => rejecting(locale, () => transport.call(op, ...args)).then(show);
  return {
    catalog: (cachedDigest) =>
      rejecting(locale, async () => {
        const { result } = await transport.call("setting.catalog", cachedDigest ? { digest: cachedDigest } : {});
        if (result.unchanged) return { unchanged: true as const, digest: result.digest };
        const items = (result.items ?? []).filter((d): d is SettingItem & { key: SettingKey } => isSettingKey(d.key)).map(toDesc);
        return { unchanged: false as const, catalog: { digest: result.digest, items, categories: toCategories(result.categories) } };
      }),
    show,
    set: (key, value) => then("setting.set", { key, value }),
    reset: (keys) => then("setting.reset", { keys: [...keys] }),
    setSystem: (key, value) => then("setting.system.set", { key, value }),
    setLock: (key, limit) => then("setting.lock.set", { key, ...limit }),
    clearLock: (key) => then("setting.lock.clear", { key }),
  };
}
