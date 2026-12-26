import { ensureContractMessages } from "../contract/catalog/messages-registry";
import { ensureCatalog, resolveBootstrapLocale } from "./catalog-registry";
import type { Locale } from "./locale";

export interface BootstrapI18nResult {
  readonly locale: Locale;
}

/**
 * 首屏渲染前并行就绪：当前 UI 语言词典 + 契约 backend messages。
 * 保证 I18nProvider 同步首帧不闪 key / 不闪回退语言。
 */
export async function bootstrapI18n(
  languages?: readonly string[],
): Promise<BootstrapI18nResult> {
  const locale = resolveBootstrapLocale(languages);
  await Promise.all([ensureCatalog(locale), ensureContractMessages()]);
  return { locale };
}
