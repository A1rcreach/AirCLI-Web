import type { SystemInfo, SystemSource } from "./source";

export const SAMPLE_SYSTEM: SystemInfo = {
  agent: { root: "/srv/airctl", socket: "/run/airctl/api.sock", unitDir: "/etc/systemd/system", controlUnit: "airctl-ctl.service", controlUser: "airctl-ctl" },
  control: { configured: true, sessionTtl: 43200, readOnly: false, channelMode: "unix", channelListen: "/run/airctl/link.sock", oidcIssuer: "https://ctl.aircreach.dev", remoteCliListen: "127.0.0.1:7443", remoteCliSessionTtl: 3600 },
  channels: [{ channel: "ctl", generation: 3 }],
};

export function createTestSystemSource(info: SystemInfo = SAMPLE_SYSTEM): SystemSource {
  return { show: async () => info };
}
