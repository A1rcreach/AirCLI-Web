import { appearancePrefsStore } from "../primitive/appearance-prefs";
import { readSettingsCache } from "../settings";
import { detectLocale, isLocale, type Locale, type Messages } from "./locale-types";

type CatalogLoader = () => Promise<Messages>;

const loaders: Record<Locale, CatalogLoader> = {
  "zh-CN": async () => {
    const { zhCN } = await import("./messages/zh-CN");
    if (!import.meta.env.DEV) return zhCN as Messages;
    const { devZhCN } = await import("./messages/dev");
    return { ...zhCN, ...devZhCN } as Messages;
  },
  en: async () => {
    const { en } = await import("./messages/en");
    if (!import.meta.env.DEV) return en as Messages;
    const { devEn } = await import("./messages/dev");
    return { ...en, ...devEn } as Messages;
  },
};

const cache = new Map<Locale, Messages>();
const inflight = new Map<Locale, Promise<Messages>>();

/** 与界面 ui.locale 同一条规则：已选语言优先，auto 再按浏览器；设置尚未生效时跟外观偏好。 */
export function resolveBootstrapLocale(
  languages: readonly string[] = globalThis.navigator?.languages ?? [],
): Locale {
  const cached = readSettingsCache()?.snapshot.values["ui.locale"];
  if (isLocale(cached)) return cached;
  if (cached === "auto") return detectLocale(languages);
  const appearance = appearancePrefsStore.get().locale;
  if (isLocale(appearance)) return appearance;
  return detectLocale(languages);
}

export function getCatalog(locale: Locale): Messages | undefined {
  return cache.get(locale);
}

export function hasCatalog(locale: Locale): boolean {
  return cache.has(locale);
}

/** 加载并缓存指定语言词典；并发调用共享同一 Promise。 */
export function ensureCatalog(locale: Locale): Promise<Messages> {
  const hit = cache.get(locale);
  if (hit) return Promise.resolve(hit);
  const pending = inflight.get(locale);
  if (pending) return pending;
  const task = loaders[locale]()
    .then((messages) => {
      cache.set(locale, messages);
      inflight.delete(locale);
      return messages;
    })
    .catch((error) => {
      inflight.delete(locale);
      throw error;
    });
  inflight.set(locale, task);
  return task;
}

/** 测试夹具：同步注入已构造的词典（生产路径禁止使用）。 */
export function installCatalogForTests(locale: Locale, messages: Messages): void {
  cache.set(locale, messages);
}

/** 测试夹具：清空缓存。 */
export function resetCatalogRegistryForTests(): void {
  cache.clear();
  inflight.clear();
}
