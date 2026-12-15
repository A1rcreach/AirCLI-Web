import { daysUntil } from "../../i18n/format";
import type { MessageKey } from "../../i18n/locale";
import type { ChannelCert, SiteCert } from "./source";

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

/** 密钥算法的显示名：ecdsa-p256 → ECDSA P-256，rsa-2048 → RSA 2048，ed25519 → Ed25519；认不得的原样显示，unknown 写“未知” */
export function certKindLabel(kind: string, unknown: string): string {
  if (kind === "unknown" || kind === "") return unknown;
  if (kind === "ed25519") return "Ed25519";
  const ecdsa = /^ecdsa-p(\d+)$/.exec(kind);
  if (ecdsa) return "ECDSA P-" + ecdsa[1];
  const rsa = /^rsa-(\d+)$/.exec(kind);
  return rsa ? "RSA " + rsa[1] : kind;
}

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

/** PEM 里的各张证书（按出现顺序） */
export function pemBlocks(pem: string): string[] {
  return pem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) ?? [];
}

/** 一张 PEM 证书 DER 的 SHA-256（十六进制）；格式不对返回 null */
export async function pemFingerprint(pem: string): Promise<string | null> {
  const body = pem.replace(/-----(BEGIN|END) CERTIFICATE-----/g, "").replace(/\s+/g, "");
  let der: Uint8Array<ArrayBuffer>;
  try {
    der = Uint8Array.from(atob(body), (ch) => ch.charCodeAt(0));
  } catch {
    return null;
  }
  if (!der.length) return null;
  const digest = await crypto.subtle.digest("SHA-256", der);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** 内部通道的当前证书：最新一张没吊销的（列表按签发先后排列） */
export function currentChannelCert(certs: readonly ChannelCert[]): ChannelCert | undefined {
  return [...certs].reverse().find((c) => !c.revokedAt);
}

export type ChannelCertState = "current" | "revoked" | "expired" | "superseded";

export function channelCertState(c: ChannelCert, current: ChannelCert | undefined, now: number): ChannelCertState {
  if (c.revokedAt) return "revoked";
  if (c.notAfter <= now) return "expired";
  return current && c.serial === current.serial ? "current" : "superseded";
}

/** 吊销理由：1–200 个字符，不含控制字符（与后端 validate.Text 一致，只为即时提示） */
export function revokeReasonIssue(reason: string): "empty" | "long" | "control" | null {
  const r = reason.trim();
  if (!r) return "empty";
  if ([...r].length > 200) return "long";
  if ([...r].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)) return "control";
  return null;
}

export const REASON_ISSUE_KEY: Record<NonNullable<ReturnType<typeof revokeReasonIssue>>, MessageKey> = {
  empty: "cert.revoke.reasonEmpty",
  long: "cert.revoke.reasonLong",
  control: "cert.revoke.reasonControl",
};
