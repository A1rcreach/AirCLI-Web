import type { ControlTransport } from "../../control";
import type { HealthResult, StatusResult } from "../../contract/contract";

/** 系统信息：主机代理与控制服务的配置文件设置、内部通道证书代次（system.config.show，全部只读展示）。 */
export interface SystemInfo {
  agent: { root: string; socket: string; unitDir: string; controlUnit: string; controlUser: string };
  control: {
    configured: boolean;
    sessionTtl: number;
    readOnly: boolean;
    channelMode: string;
    channelListen: string;
    oidcIssuer: string;
    remoteCliListen: string;
    remoteCliSessionTtl: number;
  };
  channels: readonly { channel: string; generation: number }[];
}

export interface SystemSource {
  show(signal?: AbortSignal): Promise<SystemInfo>;
  status(signal?: AbortSignal): Promise<StatusResult>;
  health(signal?: AbortSignal): Promise<HealthResult>;
}

interface Wire {
  agent: { root: string; socket: string; unit_dir: string; control_unit: string; control_user: string };
  control: { configured: boolean; session_ttl_seconds: number; read_only: boolean; channel_mode: string; channel_listen: string; oidc_issuer: string; remote_cli_listen: string; remote_cli_session_ttl_seconds: number };
  channels: { channel: string; current: number }[] | null;
}

/** system.config.show（后端 api/setting.go）：只读；运行时可改的设置不在这里，它们是 setting.* 的 system 项，只在设置面板里改。 */
export function createControlSystemSource(transport: ControlTransport): SystemSource {
  return {
    async show(signal) {
      const { result: r } = await transport.call<Wire>("system.config.show", {}, { signal });
      return {
        agent: { root: r.agent.root, socket: r.agent.socket, unitDir: r.agent.unit_dir, controlUnit: r.agent.control_unit, controlUser: r.agent.control_user },
        control: {
          configured: r.control.configured,
          sessionTtl: r.control.session_ttl_seconds,
          readOnly: r.control.read_only,
          channelMode: r.control.channel_mode,
          channelListen: r.control.channel_listen,
          oidcIssuer: r.control.oidc_issuer,
          remoteCliListen: r.control.remote_cli_listen,
          remoteCliSessionTtl: r.control.remote_cli_session_ttl_seconds,
        },
        channels: (r.channels ?? []).map((l) => ({ channel: l.channel, generation: l.current })),
      };
    },
    async status(signal) {
      const { result } = await transport.call<StatusResult>("system.status", {}, { signal });
      return result;
    },
    async health(signal) {
      const { result } = await transport.call<HealthResult>("system.health", {}, { signal });
      return result;
    },
  };
}
