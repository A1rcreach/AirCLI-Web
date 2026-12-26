import { ensureContractMessages } from "../contract/catalog/messages-registry";
import { ensureCatalog, resolveBootstrapLocale } from "./catalog-registry";
import type { Locale } from "./locale";

export interface BootstrapI18nResult {
  readonly locale: Locale;
}

/**
 * 首屏渲染前并行就绪：当前 UI 语言词典 + 契约 backend messages。
 * 使用 allSettled 兜底：正常路径同步零闪 key；若遇瞬态网络失败也不阻塞首屏挂载，由后续渲染与重试自愈。
 */
export async function bootstrapI18n(
  languages?: readonly string[],
): Promise<BootstrapI18nResult> {
  const locale = resolveBootstrapLocale(languages);
  await Promise.allSettled([ensureCatalog(locale), ensureContractMessages()]);
  return { locale };
}
