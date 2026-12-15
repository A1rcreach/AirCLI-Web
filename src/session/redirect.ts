/** 登录后回到哪里：只接受站内绝对路径；协议相对地址、反斜杠、登录页自身一律回概览。 */
export function safeRedirect(raw: unknown): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return "/overview";
  if (raw === "/login" || raw.startsWith("/login?") || raw.startsWith("/login/")) return "/overview";
  return raw;
}

export interface LoginSearch {
  redirect?: string;
}

/** /login 的查询参数：redirect 不合法时丢掉（落到默认的概览）。 */
export function parseLoginSearch(raw: Record<string, unknown>): LoginSearch {
  const r = raw.redirect;
  return typeof r === "string" && safeRedirect(r) === r ? { redirect: r } : {};
}
