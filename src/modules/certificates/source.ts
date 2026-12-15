import type { CtlTransport } from "../../ctl";

/** 站点证书的公开记录（cert.list / cert.show；私钥只在守护进程） */
export interface SiteCert {
  name: string;
  source: "import" | "acme" | string;
  /** 叶子证书的密钥算法：ecdsa-p256 / p384 / p521、rsa-<位数>、ed25519、unknown */
  kind: string;
  domains: readonly string[];
  issuer: string;
  notBefore: number;
  notAfter: number;
  fingerprint: string;
  /** PEM 证书链（叶子在前），只有 show 带 */
  chain?: string;
}

/** 守护进程链路 CA 签发的一张证书（cert.link.list 只给 CTL 链路 ctl；远程 CLI 的在身份模块） */
export interface LinkCert {
  /** ctl、remote 或 remote/<名字> */
  link: string;
  generation: number;
  /** 小写十六进制 */
  serial: string;
  notAfter: number;
  /** 0 = 没吊销 */
  revokedAt: number;
  /** 证书 DER 的 SHA-256（十六进制） */
  fingerprint: string;
  /** PEM：证书在前，链路 CA 证书在后 */
  certificate: string;
}

export interface WireLinkCert { link: string; generation: number; serial: string; not_after: number; revoked_at?: number; fingerprint: string; certificate: string }

export const toLinkCert = (c: WireLinkCert): LinkCert => ({ link: c.link, generation: c.generation, serial: c.serial, notAfter: c.not_after, revokedAt: c.revoked_at ?? 0, fingerprint: c.fingerprint, certificate: c.certificate });

export interface CertSource {
  list(signal?: AbortSignal): Promise<readonly SiteCert[]>;
  show(name: string, signal?: AbortSignal): Promise<SiteCert>;
  /** 向配置的 ACME 目录申请（密钥由守护进程生成并保管） */
  acme(name: string, domains: readonly string[]): Promise<SiteCert>;
  remove(name: string): Promise<void>;
  /** CTL 链路的全部证书，按签发先后（admin-only） */
  links(signal?: AbortSignal): Promise<readonly LinkCert[]>;
  /** 吊销 CTL 链路的当前证书，守护进程在同一步换发下一张；serial 必须是当前那张 */
  revokeLink(serial: string, reason: string): Promise<{ revoked: LinkCert; current: LinkCert }>;
}

interface WireCert { name: string; source: string; kind: string; domains: string[] | null; issuer: string; not_before: number; not_after: number; fingerprint: string; chain?: string }

const toCert = (c: WireCert): SiteCert => ({ name: c.name, source: c.source, kind: c.kind, domains: c.domains ?? [], issuer: c.issuer, notBefore: c.not_before, notAfter: c.not_after, fingerprint: c.fingerprint, ...(c.chain ? { chain: c.chain } : {}) });

export function createCtlCertSource(transport: CtlTransport): CertSource {
  return {
    async list(signal) {
      const { result } = await transport.call<{ certs: WireCert[] | null }>("cert.list", {}, { signal });
      return (result.certs ?? []).map(toCert);
    },
    async show(name, signal) {
      const { result } = await transport.call<WireCert>("cert.show", { name }, { signal });
      return toCert(result);
    },
    async acme(name, domains) {
      const { result } = await transport.call<{ op_id: string; cert: WireCert }>("cert.acme", { name, domains });
      return toCert(result.cert);
    },
    async remove(name) {
      await transport.call("cert.delete", { name });
    },
    async links(signal) {
      const { result } = await transport.call<{ certs: WireLinkCert[] | null }>("cert.link.list", {}, { signal });
      return (result.certs ?? []).map(toLinkCert);
    },
    async revokeLink(serial, reason) {
      const { result } = await transport.call<{ op_id: string; revoked: WireLinkCert; current: WireLinkCert }>("cert.link.revoke", { link: "ctl", serial, reason });
      return { revoked: toLinkCert(result.revoked), current: toLinkCert(result.current) };
    },
  };
}
