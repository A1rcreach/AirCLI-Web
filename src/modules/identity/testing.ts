import type { Cond } from "../../contract/contract";
import type { Account, IdentitySource, RemoteCert, Role, RoleRule, RoleVersion } from "./source";

export function account(p: Partial<Account>): Account {
  return { name: "zhu", roles: ["admin"], host: "", hostUid: null, disabled: false, password: true, totp: false, lockedUntil: 0, note: "", createdAt: 1_765_000_000, ...p };
}

export function rule(ops: string[], names: string[] = [], homes: string[] = [], runtimes: string[] = []): RoleRule {
  const when: Cond[] = [];
  if (names.length === 1) when.push({ eq: { left: { ref: "resource.name" }, right: { str: names[0] } } });
  else if (names.length > 1) when.push({ in: { left: { ref: "resource.name" }, right: names } });
  if (homes.length === 1) when.push({ eq: { left: { ref: "resource.home" }, right: { str: homes[0] } } });
  else if (homes.length > 1) when.push({ in: { left: { ref: "resource.home" }, right: homes } });
  if (runtimes.length === 1) when.push({ eq: { left: { ref: "resource.runtime" }, right: { str: runtimes[0] } } });
  else if (runtimes.length > 1) when.push({ in: { left: { ref: "resource.runtime" }, right: runtimes } });
  return { effect: "allow", ops, when, fields: { all: true } };
}

export function roleVersion(p: Partial<RoleVersion>): RoleVersion {
  return { role: "member", version: 1, rules: [], digest: "d1", source: "edit", templateDigest: "", createdBy: "airctl", createdAt: 1_765_000_000, ...p };
}

interface TestIdentity {
  accounts?: Account[];
  roles?: Role[];
  versions?: Record<string, RoleVersion[]>;
  remote?: RemoteCert[];
  linkCaConfigured?: boolean;
}

/** 身份替身：内存数据；写操作改动它，并记下调用 */
export function createTestIdentitySource(init: TestIdentity = {}): IdentitySource & { data: Required<TestIdentity>; calls: string[] } {
  const data: Required<TestIdentity> = { accounts: [], roles: [], versions: {}, remote: [], linkCaConfigured: true, ...structuredClone(init) };
  const calls: string[] = [];
  const edit = (name: string, f: (a: Account) => Account) => (data.accounts = data.accounts.map((a) => (a.name === name ? f(a) : a)));
  const pointer = (name: string) => data.roles.find((r) => r.name === name)?.version ?? 0;
  const append = (name: string, v: Omit<RoleVersion, "role" | "version" | "createdBy" | "createdAt">) => {
    const next = pointer(name) + 1;
    data.versions[name] = [...(data.versions[name] ?? []), { ...v, role: name, version: next, createdBy: "zhu", createdAt: 1_766_000_000 }];
    data.roles = data.roles.map((r) => (r.name === name ? { ...r, version: next } : r));
  };
  const self: IdentitySource & { data: Required<TestIdentity>; calls: string[] } = {
    data,
    calls,
    accounts: async () => data.accounts,
    createAccount: async (a) => {
      calls.push("create " + a.name + " " + a.roles.join(","));
      data.accounts.push({ name: a.name, roles: [...a.roles], host: "", hostUid: null, disabled: false, password: false, totp: false, lockedUntil: 0, note: a.note ?? "", createdAt: 1_766_000_000 });
    },
    deleteAccount: async (name) => {
      calls.push("delete " + name);
      data.accounts = data.accounts.filter((a) => a.name !== name);
    },
    setDisabled: async (name, disabled) => {
      calls.push((disabled ? "disable " : "enable ") + name);
      edit(name, (a) => ({ ...a, disabled }));
    },
    addRole: async (name, role) => {
      calls.push("role+ " + name + " " + role);
      edit(name, (a) => ({ ...a, roles: [...a.roles, role] }));
    },
    removeRole: async (name, role) => {
      calls.push("role- " + name + " " + role);
      edit(name, (a) => ({ ...a, roles: a.roles.filter((r) => r !== role) }));
    },
    bindHost: async (name, host) => {
      calls.push("bind " + name + " " + host);
      edit(name, (a) => ({ ...a, host, hostUid: 1000 }));
    },
    unbindHost: async (name) => {
      calls.push("unbind " + name);
      edit(name, (a) => ({ ...a, host: "", hostUid: null }));
    },
    roles: async () => data.roles,
    role: async (name) => {
      const role = data.roles.find((r) => r.name === name);
      if (!role) throw new Error("not found");
      return { role, current: (data.versions[name] ?? []).find((v) => v.version === role.version) ?? null };
    },
    history: async (name) => data.versions[name] ?? [],
    rollback: async (name, to, expect) => {
      calls.push("rollback " + name + " " + to + " @" + expect);
      const v = (data.versions[name] ?? []).find((x) => x.version === to);
      if (v) append(name, { rules: v.rules, digest: v.digest, source: "rollback", templateDigest: v.templateDigest });
    },
    reset: async (name, expect) => {
      calls.push("reset " + name + " @" + expect);
      const f = [...(data.versions[name] ?? [])].reverse().find((x) => x.source === "managed" || x.source === "reset");
      if (f) append(name, { rules: f.rules, digest: f.digest, source: "reset", templateDigest: f.digest });
    },
    remoteCerts: async () => (data.linkCaConfigured ? { configured: true, certs: data.remote } : { configured: false }),
    revokeRemote: async (name, reason) => {
      calls.push("revoke " + name + " " + reason);
      data.remote = data.remote.map((c) => (c.name === name && !c.revokedAt ? { ...c, revokedAt: 1_766_000_000 } : c));
    },
  };
  return self;
}
