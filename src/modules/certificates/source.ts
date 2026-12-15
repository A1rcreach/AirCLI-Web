import type { CtlTransport } from "../../ctl";

/** 站点证书的公开记录（cert.list / cert.show；私钥只在守护进程） */
export interface SiteCert {
  name: string;
  source: "import" | "acme" | string;
  domains: readonly string[];
  issuer: string;
  notBefore: number;
  notAfter: number;
  fingerprint: string;
  /** PEM 证书链（叶子在前），只有 show 带 */
  chain?: string;
}

export interface CertSource {
  list(signal?: AbortSignal): Promise<readonly SiteCert[]>;
  show(name: string, signal?: AbortSignal): Promise<SiteCert>;
  /** 向配置的 ACME 目录申请（密钥由守护进程生成并保管） */
  acme(name: string, domains: readonly string[]): Promise<SiteCert>;
  remove(name: string): Promise<void>;
}

interface WireCert { name: string; source: string; domains: string[] | null; issuer: string; not_before: number; not_after: number; fingerprint: string; chain?: string }

const toCert = (c: WireCert): SiteCert => ({ name: c.name, source: c.source, domains: c.domains ?? [], issuer: c.issuer, notBefore: c.not_before, notAfter: c.not_after, fingerprint: c.fingerprint, ...(c.chain ? { chain: c.chain } : {}) });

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
  };
}
