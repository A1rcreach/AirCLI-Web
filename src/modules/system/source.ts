import type { CtlTransport } from "../../ctl";

/** 系统信息：守护进程与 CTL 服务的配置文件设置、链路证书代次（system.config.show，全部只读展示）。 */
export interface SystemInfo {
  daemon: { root: string; socket: string; unitDir: string; ctlUnit: string; ctlUser: string };
  ctl: {
    configured: boolean;
    sessionTtl: number;
    readOnly: boolean;
    linkMode: string;
    linkListen: string;
    oidcIssuer: string;
    remoteCliListen: string;
    remoteCliSessionTtl: number;
  };
  links: readonly { link: string; generation: number }[];
}

export interface SystemSource {
  show(signal?: AbortSignal): Promise<SystemInfo>;
}

interface Wire {
  daemon: { root: string; socket: string; unit_dir: string; ctl_unit: string; ctl_user: string };
  ctl: { configured: boolean; session_ttl_seconds: number; read_only: boolean; link_mode: string; link_listen: string; oidc_issuer: string; remote_cli_listen: string; remote_cli_session_ttl_seconds: number };
  links: { link: string; current: number }[] | null;
}

/** system.config.show（后端 api/setting.go）：只读；运行时可改的设置不在这里，它们是 setting.* 的 system 项，只在设置面板里改。 */
export function createCtlSystemSource(transport: CtlTransport): SystemSource {
  return {
    async show(signal) {
      const { result: r } = await transport.call<Wire>("system.config.show", {}, { signal });
      return {
        daemon: { root: r.daemon.root, socket: r.daemon.socket, unitDir: r.daemon.unit_dir, ctlUnit: r.daemon.ctl_unit, ctlUser: r.daemon.ctl_user },
        ctl: {
          configured: r.ctl.configured,
          sessionTtl: r.ctl.session_ttl_seconds,
          readOnly: r.ctl.read_only,
          linkMode: r.ctl.link_mode,
          linkListen: r.ctl.link_listen,
          oidcIssuer: r.ctl.oidc_issuer,
          remoteCliListen: r.ctl.remote_cli_listen,
          remoteCliSessionTtl: r.ctl.remote_cli_session_ttl_seconds,
        },
        links: (r.links ?? []).map((l) => ({ link: l.link, generation: l.current })),
      };
    },
  };
}
