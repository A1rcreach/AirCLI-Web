import type { HostGroup, HostGroupsSource } from "./source";

export function hostGroup(p: Partial<HostGroup> = {}): HostGroup {
  return {
    name: "devs",
    gid: 2001,
    manageable: true,
    members: ["alice"],
    ...p,
  };
}

interface TestHostGroupsInit {
  groups?: HostGroup[];
  failOn?: Partial<Record<keyof HostGroupsSource, Error>>;
}

export function createTestHostGroupsSource(
  init: TestHostGroupsInit = {},
): HostGroupsSource & { groups: HostGroup[]; calls: string[] } {
  const groups: HostGroup[] = structuredClone(init.groups ?? []);
  const calls: string[] = [];
  const maybeFail = (method: keyof HostGroupsSource) => {
    const err = init.failOn?.[method];
    if (err) throw err;
  };

  return {
    groups,
    calls,
    async list() {
      calls.push("list");
      maybeFail("list");
      return structuredClone(groups);
    },
    async create(name) {
      calls.push("create " + name);
      maybeFail("create");
      groups.push(hostGroup({ name, gid: 2000 + groups.length + 1, members: [] }));
    },
    async remove(name) {
      calls.push("delete " + name);
      maybeFail("remove");
      const idx = groups.findIndex((g) => g.name === name);
      if (idx >= 0) groups.splice(idx, 1);
    },
    async addMember(group, user) {
      calls.push("member+ " + group + " " + user);
      maybeFail("addMember");
      const g = groups.find((x) => x.name === group);
      if (g && !g.members.includes(user)) g.members.push(user);
    },
    async removeMember(group, user) {
      calls.push("member- " + group + " " + user);
      maybeFail("removeMember");
      const g = groups.find((x) => x.name === group);
      if (g) g.members = g.members.filter((m) => m !== user);
    },
  };
}
