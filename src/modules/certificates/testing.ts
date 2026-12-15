import type { CertSource, SiteCert } from "./source";

export function siteCert(p: Partial<SiteCert>): SiteCert {
  return { name: "site", source: "acme", domains: ["example.com"], issuer: "R11", notBefore: 0, notAfter: 0, fingerprint: "ab".repeat(32), ...p };
}

/** 证书替身：内存里的列表，acme / remove 会改动它 */
export function createTestCertSource(initial: SiteCert[] = []): CertSource & { certs: SiteCert[] } {
  const self = {
    certs: [...initial],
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
