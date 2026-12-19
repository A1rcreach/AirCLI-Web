import type { CertSource, ChannelCert, ChannelCertsState, SiteCert } from "./source";

export function siteCert(p: Partial<SiteCert>): SiteCert {
  return { name: "site", source: "acme", kind: "ecdsa-p256", domains: ["example.com"], issuer: "R11", notBefore: 0, notAfter: 0, fingerprint: "ab".repeat(32), ...p };
}

export function channelCert(p: Partial<ChannelCert>): ChannelCert {
  return { channel: "ctl", generation: 1, serial: "0a", notAfter: 0, revokedAt: 0, fingerprint: "cd".repeat(32), certificate: "-----BEGIN CERTIFICATE-----\nAAA\n-----END CERTIFICATE-----\n-----BEGIN CERTIFICATE-----\nQkJC\n-----END CERTIFICATE-----\n", ...p };
}

/** 证书替身：内存里的列表，acme / remove 会改动它；revokeChannelCert 吊销当前那张并换发下一代，理由记在 revocations */
export function createTestCertSource(initial: SiteCert[] = [], channelInit: ChannelCert[] = [], options?: { linkCaConfigured?: boolean }): CertSource & { certs: SiteCert[]; channelCerts: ChannelCert[]; revocations: string[]; linkCaConfigured: boolean } {
  const self = {
    certs: [...initial],
    channelCerts: [...channelInit],
    revocations: [] as string[],
    linkCaConfigured: options?.linkCaConfigured ?? true,
    listChannelCerts: async (): Promise<ChannelCertsState> => (self.linkCaConfigured ? { configured: true, certs: self.channelCerts } : { configured: false }),
    revokeChannelCert: async (serial: string, reason: string) => {
      const cur = [...self.channelCerts].reverse().find((c) => !c.revokedAt);
      if (!cur || cur.serial !== serial) throw new Error("conflict");
      const revoked = { ...cur, revokedAt: 1_766_000_000 };
      const next = channelCert({ generation: cur.generation + 1, serial: (parseInt(cur.serial, 16) + 1).toString(16), notAfter: cur.notAfter });
      self.channelCerts = [...self.channelCerts.map((c) => (c.serial === serial ? revoked : c)), next];
      self.revocations.push(serial + " " + reason);
      return { revoked, current: next };
    },
    list: async () => self.certs,
    show: async (name: string) => {
      const c = self.certs.find((x) => x.name === name);
      if (!c) throw new Error("not found");
      return { ...c, chain: "-----BEGIN CERTIFICATE-----\nAAA\n-----END CERTIFICATE-----\n-----BEGIN CERTIFICATE-----\nBBB\n-----END CERTIFICATE-----\n" };
    },
    acme: async (name: string, domains: readonly string[]) => {
      const c = siteCert({ name, domains: [...domains] });
      self.certs.push(c);
      return c;
    },
    remove: async (name: string) => {
      self.certs = self.certs.filter((c) => c.name !== name);
    },
  };
  return self;
}
