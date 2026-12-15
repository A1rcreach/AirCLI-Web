import type { CtlTransport } from "../../ctl";

/** 系统信息：守护进程与 CTL 服务的配置文件设置、链路证书代次、运行时可改的设置（全部只读展示）。 */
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
  runtime: readonly RuntimeSetting[];
}

export interface RuntimeSetting {
  key: string;
  current: number;
  default: number;
  min: number;
  max: number;
  note: string;
  updatedBy: string;
  updatedAt: number;
}

export interface SystemSource {
  show(signal?: AbortSignal): Promise<SystemInfo>;
}

interface Wire {
  daemon: { root: string; socket: string; unit_dir: string; ctl_unit: string; ctl_user: string };
  ctl: { configured: boolean; session_ttl_seconds: number; read_only: boolean; link_mode: string; link_listen: string; oidc_issuer: string; remote_cli_listen: string; remote_cli_session_ttl_seconds: number };
  links: { link: string; current: number }[] | null;
  editable: { key: string; current: number; default: number; min: number; max: number; note: string; updated_by?: string; updated_at?: number }[] | null;
}

/**
 * 现在的后端 op 是 system.settings.show（决定 13 计划在 C-1 批次改名 system.config.show，并把可改部分并入 setting.* 注册表）。
 * 本页只读：运行时设置的修改走设置面板那一套，不在这里另开 system.settings.set 第二套写入口。
 */
export function createCtlSystemSource(transport: CtlTransport): SystemSource {
  return {
    async show(signal) {
      const { result: r } = await transport.call<Wire>("system.settings.show", {}, { signal });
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
        runtime: (r.editable ?? []).map((s) => ({ key: s.key, current: s.current, default: s.default, min: s.min, max: s.max, note: s.note, updatedBy: s.updated_by ?? "", updatedAt: s.updated_at ?? 0 })),
      };
    },
  };
}
