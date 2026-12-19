/** 证书页的地址搜索参数解析：只被路由 validateSearch 静态引用，保持零运行时依赖。 */

export const EXPIRING = [30, 14, 7] as const;
export type Expiring = (typeof EXPIRING)[number];

export interface CertSearch {
  /** 分区：站点证书（默认）或内部通道证书 */
  view?: "channel";
  kind?: "import" | "acme";
  expiring?: Expiring;
  q?: string;
}

export function parseCertSearch(raw: Record<string, unknown>): CertSearch {
  const out: CertSearch = {};
  if (raw.view === "channel") out.view = "channel";
  if (raw.kind === "import" || raw.kind === "acme") out.kind = raw.kind;
  const e = Number(raw.expiring);
  if ((EXPIRING as readonly number[]).includes(e)) out.expiring = e as Expiring;
  if (typeof raw.q === "string" && raw.q.trim()) out.q = raw.q.trim();
  return out;
}
