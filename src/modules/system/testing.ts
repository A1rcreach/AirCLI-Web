import type { SystemInfo, SystemSource } from "./source";

export const SAMPLE_SYSTEM: SystemInfo = {
  daemon: { root: "/srv/airctl", socket: "/run/airctl/daemon.sock", unitDir: "/etc/systemd/system", ctlUnit: "airctl-ctl.service", ctlUser: "airctl-ctl" },
  ctl: { configured: true, sessionTtl: 43200, readOnly: false, linkMode: "unix", linkListen: "/run/airctl/link.sock", oidcIssuer: "https://ctl.aircreach.dev", remoteCliListen: "127.0.0.1:7443", remoteCliSessionTtl: 3600 },
  links: [{ link: "ctl", generation: 3 }],
};

export function createTestSystemSource(info: SystemInfo = SAMPLE_SYSTEM): SystemSource {
  return { show: async () => info };
}
