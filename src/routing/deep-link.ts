import type { RouteParams, RoutePath, RouteSearch } from "./paths";

/** 纯函数：生成 history 深链（CLI、通知、审计详情用同一个格式）。$name 由 params 替换，搜索参数按键排序。 */
export function buildHref({ to, params, search }: { to: RoutePath; params?: RouteParams; search?: RouteSearch }): string {
  const path = to.replace(/\$([A-Za-z_]+)/g, (_, name: string) => {
    const value = params?.[name];
    if (value === undefined) throw new Error(`缺少路径参数 ${name}`);
    return encodeURIComponent(value);
  });
  const query = new URLSearchParams();
  for (const key of Object.keys(search ?? {}).sort()) {
    const value = search?.[key];
    if (value === undefined) continue;
    if (Array.isArray(value)) for (const v of value) query.append(key, String(v));
    else query.set(key, String(value));
  }
  const qs = query.toString();
  return qs ? `${path}?${qs}` : path;
}
