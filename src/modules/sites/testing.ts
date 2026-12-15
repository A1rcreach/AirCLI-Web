import type { GatewaySite, GatewaySource, GatewayStatus } from "./source";

export function gatewayStatus(p: Partial<GatewayStatus> = {}): GatewayStatus {
  return {
    phase: "running",
    generation: 3,
    pid: 4242,
    startedAt: 1_766_000_000,
    restarts: 0,
    retryAt: 0,
    lastExit: "",
    sandbox: "landlock ABI 6",
    sites: 2,
    certs: [{ name: "web", target: "/var/lib/airctl/place/web/g2", fingerprint: "ab".repeat(32), previousTarget: "", previousFingerprint: "" }],
    ...p,
  };
}

export function gatewaySite(p: Partial<GatewaySite> = {}): GatewaySite {
  return { name: "web", hosts: ["example.com", "www.example.com"], cert: "web", routes: [{ path: "/", upstream: "console" }], ...p };
}

/** 网关替身：内存里的站点，写操作记在 calls 里；status 为 null 表示没有配置网关 */
export function createTestGatewaySource(init: { status?: GatewayStatus | null; sites?: GatewaySite[] } = {}): GatewaySource & { sitesNow: GatewaySite[]; calls: string[] } {
  const status = init.status === undefined ? gatewayStatus() : init.status;
  const self = {
    sitesNow: [...(init.sites ?? [])],
    calls: [] as string[],
    status: async () => status,
    sites: async () => self.sitesNow,
    setSite: async (site: GatewaySite) => {
      self.calls.push("set " + site.name);
      self.sitesNow = [site, ...self.sitesNow.filter((s) => s.name !== site.name)];
    },
    deleteSite: async (name: string) => {
      self.calls.push("delete " + name);
      self.sitesNow = self.sitesNow.filter((s) => s.name !== name);
    },
    apply: async () => {
      self.calls.push("apply");
    },
  };
  return self;
}
