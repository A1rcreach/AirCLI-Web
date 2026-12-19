/** 站点列表的地址搜索参数解析：只被路由 validateSearch 静态引用，保持零运行时依赖。 */

export interface SiteSearch {
  q?: string;
}

export function parseSiteSearch(raw: Record<string, unknown>): SiteSearch {
  const q = typeof raw.q === "string" ? raw.q.trim() : "";
  return q ? { q } : {};
}
