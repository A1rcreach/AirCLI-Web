import type { ControlTransport, OpCallArgs, OpName } from "../../control";
import type { GroupInfo, GroupMemberParams } from "../../contract/contract";

export type HostGroup = GroupInfo;

export interface HostGroupsSource {
  list(signal?: AbortSignal): Promise<readonly HostGroup[]>;
  create(name: string): Promise<void>;
  remove(name: string): Promise<void>;
  addMember(group: string, user: string): Promise<void>;
  removeMember(group: string, user: string): Promise<void>;
}

export function createControlHostGroupsSource(transport: ControlTransport): HostGroupsSource {
  const write = async <K extends OpName>(op: K, ...args: OpCallArgs<K>) => void (await transport.call(op, ...args));
  return {
    async list(signal) {
      const { result } = await transport.call("group.list", {}, { signal });
      return result ?? [];
    },
    create: (name) => write("group.create", { name }),
    remove: (name) => write("group.delete", { name }),
    addMember: (group, user) => write("group.member.add", { group, host_user: user } satisfies GroupMemberParams),
    removeMember: (group, user) => write("group.member.remove", { group, host_user: user } satisfies GroupMemberParams),
  };
}

declare module "../../ports/sources-context" {
  interface AppSourceRegistry {
    hostGroups: HostGroupsSource;
  }
}
