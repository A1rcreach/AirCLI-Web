import type { ControlTransport } from "../../control";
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
  const write = async (op: Parameters<ControlTransport["call"]>[0], params: object) => void (await transport.call(op, params));
  return {
    async list(signal) {
      const { result } = await transport.call<GroupInfo[] | null>("group.list", {}, { signal });
      return result ?? [];
    },
    create: (name) => write("group.create", { name }),
    remove: (name) => write("group.delete", { name }),
    addMember: (group, user) => write("group.member.add", { group, host_user: user } satisfies GroupMemberParams),
    removeMember: (group, user) => write("group.member.remove", { group, host_user: user } satisfies GroupMemberParams),
  };
}
