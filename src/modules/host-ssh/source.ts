import type { ControlTransport } from "../../control";
import type { SSHKeyAddParams, SSHKeyInfo, SSHKeyListParams, SSHKeyRefParams } from "../../contract/contract";

export type HostSSHKey = SSHKeyInfo;

export interface HostSSHSource {
  list(user: string, signal?: AbortSignal): Promise<readonly HostSSHKey[]>;
  add(user: string, publicKey: string, name: string): Promise<void>;
  revoke(user: string, fingerprint: string): Promise<void>;
}

export function createControlHostSSHSource(transport: ControlTransport): HostSSHSource {
  const write = async (op: Parameters<ControlTransport["call"]>[0], params: object) => void (await transport.call(op, params));
  return {
    async list(user, signal) {
      const { result } = await transport.call<SSHKeyInfo[] | null>("sshkey.list", { host_user: user } satisfies SSHKeyListParams, { signal });
      return result ?? [];
    },
    add: (user, publicKey, name) => write("sshkey.add", { host_user: user, public_key: publicKey, name } satisfies SSHKeyAddParams),
    revoke: (user, fingerprint) => write("sshkey.revoke", { host_user: user, fingerprint } satisfies SSHKeyRefParams),
  };
}
