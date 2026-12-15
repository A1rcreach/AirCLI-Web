import type { SystemInfo, SystemSource } from "./source";

export const SAMPLE_SYSTEM: SystemInfo = {
  daemon: { root: "/srv/airctl", socket: "/run/airctl/daemon.sock", unitDir: "/etc/systemd/system", ctlUnit: "airctl-ctl.service", ctlUser: "airctl-ctl" },
  ctl: { configured: true, sessionTtl: 43200, readOnly: false, linkMode: "unix", linkListen: "/run/airctl/link.sock", oidcIssuer: "https://ctl.aircreach.dev", remoteCliListen: "127.0.0.1:7443", remoteCliSessionTtl: 3600 },
  links: [{ link: "ctl", generation: 3 }],
  runtime: [
    { key: "identity.login.max_failures", current: 5, default: 5, min: 3, max: 20, note: "failed sign-ins before a lockout", updatedBy: "", updatedAt: 0 },
    { key: "identity.oidc.rotation_grace_seconds", current: 1800, default: 600, min: 60, max: 86400, note: "how long a retired signing key still verifies", updatedBy: "zhu", updatedAt: 1_765_000_000 },
  ],
};

export function createTestSystemSource(info: SystemInfo = SAMPLE_SYSTEM): SystemSource {
  return { show: async () => info };
}
