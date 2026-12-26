import type { ControlTransport, OpCallArgs, OpName } from "../../control";
import type { UserCreateParams, UserInfo, UserListParams } from "../../contract/contract";

export type HostUser = UserInfo;

export interface HostUsersSource {
  list(signal?: AbortSignal): Promise<readonly HostUser[]>;
  show(name: string, signal?: AbortSignal): Promise<HostUser>;
  create(p: UserCreateParams): Promise<void>;
  disable(name: string): Promise<void>;
  enable(name: string): Promise<void>;
  remove(name: string): Promise<void>;
  grantSudo(name: string): Promise<void>;
  revokeSudo(name: string): Promise<void>;
}

export function createControlHostUsersSource(transport: ControlTransport): HostUsersSource {
  const write = async <K extends OpName>(op: K, ...args: OpCallArgs<K>) => void (await transport.call(op, ...args));
  return {
    async list(signal) {
      const { result } = await transport.call("host_user.list", { kind: "", group: "" } satisfies UserListParams, { signal });
      return result ?? [];
    },
    async show(name, signal) {
      const { result } = await transport.call("host_user.show", { name }, { signal });
      return result;
    },
    create: (p) => write("host_user.create", p),
    disable: (name) => write("host_user.disable", { name }),
    enable: (name) => write("host_user.enable", { name }),
    remove: (name) => write("host_user.delete", { name }),
    grantSudo: (name) => write("host_user.sudo.grant", { name }),
    revokeSudo: (name) => write("host_user.sudo.revoke", { name }),
  };
}

declare module "../../ports/sources-context" {
  interface AppSourceRegistry {
    hostUsers: HostUsersSource;
  }
}
