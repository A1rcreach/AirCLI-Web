import { daysUntil } from "../../i18n/format";
import type { SiteCert } from "./source";

/** 到期分档（pages.md：30 / 14 / 7 天三档颜色 + 文字） */
export type ExpiryTier = "expired" | "d7" | "d14" | "d30" | "ok";

export function expiryTier(notAfter: number, now: number): ExpiryTier {
  if (notAfter <= now) return "expired";
  const d = daysUntil(notAfter, now);
  if (d <= 7) return "d7";
  if (d <= 14) return "d14";
  if (d <= 30) return "d30";
  return "ok";
}

export const EXPIRING = [30, 14, 7] as const;
export type Expiring = (typeof EXPIRING)[number];

export interface CertSearch {
  kind?: "import" | "acme";
  expiring?: Expiring;
  q?: string;
}

export function parseCertSearch(raw: Record<string, unknown>): CertSearch {
  const out: CertSearch = {};
  if (raw.kind === "import" || raw.kind === "acme") out.kind = raw.kind;
  const e = Number(raw.expiring);
  if ((EXPIRING as readonly number[]).includes(e)) out.expiring = e as Expiring;
  if (typeof raw.q === "string" && raw.q.trim()) out.q = raw.q.trim();
  return out;
}

/** 按到期时间升序（最急的在前） */
export function filterCerts(certs: readonly SiteCert[], s: CertSearch, now: number): SiteCert[] {
  const q = s.q?.toLowerCase();
  return [...certs]
    .filter((c) => (!s.kind || c.source === s.kind) && (!s.expiring || daysUntil(c.notAfter, now) <= s.expiring) && (!q || [c.name, c.issuer, ...c.domains].some((v) => v.toLowerCase().includes(q))))
    .sort((a, b) => a.notAfter - b.notAfter);
}

/** PEM 链里的证书张数 */
export function chainLength(pem: string | undefined): number {
  return pem ? (pem.match(/-----BEGIN CERTIFICATE-----/g) ?? []).length : 0;
}

/** 域名输入：逗号、空白分隔，去重 */
export function parseDomains(text: string): string[] {
  return [...new Set(text.split(/[\s,，]+/).map((d) => d.trim().toLowerCase()).filter(Boolean))];
}
