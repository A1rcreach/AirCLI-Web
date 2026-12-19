/** 账号列表的地址搜索参数解析：只被路由 validateSearch 静态引用，保持零运行时依赖。 */

export interface AccountSearch {
  q?: string;
  role?: string;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export function parseAccountSearch(raw: Record<string, unknown>): AccountSearch {
  const out: AccountSearch = {};
  const q = str(raw.q);
  const role = str(raw.role);
  if (q) out.q = q;
  if (role) out.role = role;
  return out;
}
