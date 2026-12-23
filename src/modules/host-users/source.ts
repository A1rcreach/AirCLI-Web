import type { ControlTransport } from "../../control";
import type {
  SSHKeyAddParams,
  SSHKeyGenerateParams,
  SSHKeyGenerateResult,
  SSHKeyInfo,
  SSHKeyListParams,
  SSHKeyRefParams,
  SSHKeyRotateParams,
  SshdResult,
  SshdSetParams,
  UserCreateParams,
  UserInfo,
  UserListParams,
  UserParams,
} from "../../contract/contract";

export type HostUser = UserInfo;
export type HostSSHKey = SSHKeyInfo;
export type HostSSHKeyGenerated = SSHKeyGenerateResult;
export type HostSshdState = SshdResult;

export interface HostUsersSource {
  list(signal?: AbortSignal): Promise<readonly HostUser[]>;
  show(name: string, signal?: AbortSignal): Promise<HostUser>;
  create(p: UserCreateParams): Promise<void>;
  disable(name: string): Promise<void>;
  enable(name: string): Promise<void>;
  remove(name: string): Promise<void>;
  grantSudo(name: string): Promise<void>;
  revokeSudo(name: string): Promise<void>;
  listKeys(user: string, signal?: AbortSignal): Promise<readonly HostSSHKey[]>;
  addKey(p: SSHKeyAddParams): Promise<void>;
  generateKey(p: SSHKeyGenerateParams): Promise<HostSSHKeyGenerated>;
  enableKey(p: SSHKeyRefParams): Promise<void>;
  disableKey(p: SSHKeyRefParams): Promise<void>;
  rotateKey(p: SSHKeyRotateParams): Promise<void>;
  revokeKey(p: SSHKeyRefParams): Promise<void>;
  pruneKeys(user: string): Promise<void>;
  showSshd(signal?: AbortSignal): Promise<HostSshdState>;
  setSshd(p: SshdSetParams): Promise<void>;
}

export function createControlHostUsersSource(transport: ControlTransport): HostUsersSource {
  const write = async (op: Parameters<ControlTransport["call"]>[0], params: object) => void (await transport.call(op, params));
  return {
    async list(signal) {
      const { result } = await transport.call<UserInfo[] | null>("host_user.list", { kind: "", group: "" } satisfies UserListParams, { signal });
      return result ?? [];
    },
    async show(name, signal) {
      const { result } = await transport.call<UserInfo>("host_user.show", { name }, { signal });
      return result;
    },
    create: (p) => write("host_user.create", p),
    disable: (name) => write("host_user.disable", { name }),
    enable: (name) => write("host_user.enable", { name }),
    remove: (name) => write("host_user.delete", { name }),
    grantSudo: (name) => write("host_user.sudo.grant", { name }),
    revokeSudo: (name) => write("host_user.sudo.revoke", { name }),
    async listKeys(user, signal) {
      const { result } = await transport.call<SSHKeyInfo[] | null>("sshkey.list", { host_user: user } satisfies SSHKeyListParams, { signal });
      return result ?? [];
    },
    addKey: (p) => write("sshkey.add", p),
    async generateKey(p) {
      const { result } = await transport.call<SSHKeyGenerateResult>("sshkey.generate", p);
      return result;
    },
    enableKey: (p) => write("sshkey.enable", p),
    disableKey: (p) => write("sshkey.disable", p),
    rotateKey: (p) => write("sshkey.rotate", p),
    revokeKey: (p) => write("sshkey.revoke", p),
    pruneKeys: (user) => write("sshkey.prune", { host_user: user } satisfies UserParams),
    async showSshd(signal) {
      const { result } = await transport.call<SshdResult>("sshd.show", {}, { signal });
      return { settings: result?.settings ?? {}, managed: result?.managed ?? {} };
    },
    setSshd: (p) => write("sshd.set", p),
  };
}
