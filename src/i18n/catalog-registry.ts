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

/**
 * 与 I18nProvider 在 !settingsLive 阶段保持同一条优先级规则：
 * 本地外观偏好优先（用户刚切过语言立即生效），其次设置缓存，auto 或缺省按浏览器语言探测。
 */
export function resolveBootstrapLocale(
  languages: readonly string[] = globalThis.navigator?.languages ?? [],
): Locale {
  const appearance = appearancePrefsStore.get().locale;
  if (isLocale(appearance)) return appearance;
  const cached = readSettingsCache()?.snapshot.values["ui.locale"];
  if (isLocale(cached)) return cached;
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
