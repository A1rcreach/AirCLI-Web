import type { ControlTransport } from "../../control";
import type {
  SSHKeyAddParams,
  SSHKeyGenerateParams,
  SSHKeyGenerateResult,
  SSHKeyInfo,
  SSHKeyListParams,
  SSHKeyRefParams,
  SSHKeyRotateParams,
  UserParams,
} from "../../contract/contract";

export type HostSSHKey = SSHKeyInfo;
export type HostSSHKeyGenerated = SSHKeyGenerateResult;

export interface SshKeysSource {
  list(user: string, signal?: AbortSignal): Promise<readonly HostSSHKey[]>;
  add(p: SSHKeyAddParams): Promise<void>;
  generate(p: SSHKeyGenerateParams): Promise<HostSSHKeyGenerated>;
  enable(p: SSHKeyRefParams): Promise<void>;
  disable(p: SSHKeyRefParams): Promise<void>;
  rotate(p: SSHKeyRotateParams): Promise<void>;
  revoke(p: SSHKeyRefParams): Promise<void>;
  prune(user: string): Promise<void>;
}

export function createControlSshKeysSource(transport: ControlTransport): SshKeysSource {
  const write = async (op: Parameters<ControlTransport["call"]>[0], params: object) => void (await transport.call(op, params));
  return {
    async list(user, signal) {
      const { result } = await transport.call<SSHKeyInfo[] | null>("sshkey.list", { host_user: user } satisfies SSHKeyListParams, { signal });
      return result ?? [];
    },
    add: (p) => write("sshkey.add", p),
    async generate(p) {
      const { result } = await transport.call<SSHKeyGenerateResult>("sshkey.generate", p);
      return result;
    },
    enable: (p) => write("sshkey.enable", p),
    disable: (p) => write("sshkey.disable", p),
    rotate: (p) => write("sshkey.rotate", p),
    revoke: (p) => write("sshkey.revoke", p),
    prune: (user) => write("sshkey.prune", { host_user: user } satisfies UserParams),
  };
}
