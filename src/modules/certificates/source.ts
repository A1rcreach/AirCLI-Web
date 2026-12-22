import { isUnsupportedError, type ControlTransport } from "../../control";
import { ChannelCTL, type CertChannelRevokeParams, type CertChannelRevokeResult, type ChannelCertsResult, type ChannelCert as WireChannelCert } from "../../contract/contract";

/** 站点证书的公开记录（cert.list / cert.show；私钥只在主机代理） */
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

/** 内部通道 CA 签发的一张证书（cert.channel.list 只给控制服务的内部通道 ctl；远程命令行客户端证书在身份模块） */
export interface ChannelCert {
  /** 内部通道名：ctl */
  channel: string;
  generation: number;
  /** 小写十六进制 */
  serial: string;
  notAfter: number;
  /** 0 = 没吊销 */
  revokedAt: number;
  /** 证书 DER 的 SHA-256（十六进制） */
  fingerprint: string;
  /** PEM：证书在前，内部通道 CA 证书在后 */
  certificate: string;
}

export const toChannelCert = (c: WireChannelCert): ChannelCert => ({ channel: c.channel, generation: c.generation, serial: c.serial, notAfter: c.not_after, revokedAt: c.revoked_at ?? 0, fingerprint: c.fingerprint, certificate: c.certificate });

/** 内部通道证书列表状态：configured=false 表示控制服务未配置内部链路 CA（AIR-UNSUPPORTED）。 */
export type ChannelCertsState =
  | { readonly configured: true; readonly certs: readonly ChannelCert[] }
  | { readonly configured: false };

export interface CertSource {
  list(signal?: AbortSignal): Promise<readonly SiteCert[]>;
  show(name: string, signal?: AbortSignal): Promise<SiteCert>;
  /** 向配置的 ACME 目录申请（密钥由主机代理生成并保管） */
  acme(name: string, domains: readonly string[]): Promise<SiteCert>;
  remove(name: string): Promise<void>;
  /** 控制服务内部通道的全部证书，按签发先后（admin-only） */
  listChannelCerts(signal?: AbortSignal): Promise<ChannelCertsState>;
  /** 吊销控制服务内部通道的当前证书，主机代理在同一步换发下一张；serial 必须是当前那张 */
  revokeChannelCert(serial: string, reason: string): Promise<{ revoked: ChannelCert; current: ChannelCert }>;
}

interface WireCert { name: string; source: string; kind: string; domains: string[] | null; issuer: string; not_before: number; not_after: number; fingerprint: string; chain?: string }

const toCert = (c: WireCert): SiteCert => ({ name: c.name, source: c.source, kind: c.kind, domains: c.domains ?? [], issuer: c.issuer, notBefore: c.not_before, notAfter: c.not_after, fingerprint: c.fingerprint, ...(c.chain ? { chain: c.chain } : {}) });

export function createControlCertSource(transport: ControlTransport, hub: ControlTransport = transport): CertSource {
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
    async listChannelCerts(signal) {
      try {
        const { result } = await hub.call<ChannelCertsResult>("cert.channel.list", {}, { signal });
        return { configured: true, certs: (result.certs ?? []).map(toChannelCert) };
      } catch (err) {
        if (isUnsupportedError(err)) return { configured: false };
        throw err;
      }
    },
    async revokeChannelCert(serial, reason) {
      const { result } = await hub.call<CertChannelRevokeResult>("cert.channel.revoke", { channel: ChannelCTL, serial, reason } satisfies CertChannelRevokeParams);
      return { revoked: toChannelCert(result.revoked), current: toChannelCert(result.current) };
    },
  };
}
