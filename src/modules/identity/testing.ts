import type { Account, IdentitySource, OidcClient, OidcKey, RemoteCert, Role, RoleRule, RoleVersion, Session } from "./source";

/** 测试用会话：当前登录的是 zhu（sessions 不带 user 时返回 zhu 的） */
export function session(p: Partial<Session>): Session {
  return { id: "s1", user: "zhu", via: "web", createdAt: 1_766_000_000, lastSeenAt: 1_766_000_100, expiresAt: 1_766_086_400, current: false, ...p };
}

export function account(p: Partial<Account>): Account {
  return { name: "zhu", roles: ["admin"], host: "", hostUid: null, disabled: false, password: true, totp: false, lockedUntil: 0, note: "", createdAt: 1_765_000_000, ...p };
}

export function rule(ops: string[], names: string[] = [], kinds: string[] = []): RoleRule {
  return { ops, selector: { names, kinds, plainOnly: false } };
}

export function roleVersion(p: Partial<RoleVersion>): RoleVersion {
  return { role: "user", version: 1, rules: [], digest: "d1", source: "edit", factoryDigest: "", createdBy: "airctl", createdAt: 1_765_000_000, ...p };
}

interface TestIdentity {
  accounts?: Account[];
  roles?: Role[];
  versions?: Record<string, RoleVersion[]>;
  clients?: OidcClient[];
  keys?: OidcKey[];
  remote?: RemoteCert[];
  sessions?: Session[];
}

/** 身份替身：内存数据；写操作改动它，并记下调用 */
export function createTestIdentitySource(init: TestIdentity = {}): IdentitySource & { data: Required<TestIdentity>; calls: string[] } {
  const data: Required<TestIdentity> = { accounts: [], roles: [], versions: {}, clients: [], keys: [], remote: [], sessions: [], ...structuredClone(init) };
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
      data.accounts.push({ name: a.name, roles: [...a.roles], host: a.host ?? "", hostUid: null, disabled: false, password: false, totp: false, lockedUntil: 0, note: a.note ?? "", createdAt: 1_766_000_000 });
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
      if (v) append(name, { rules: v.rules, digest: v.digest, source: "rollback", factoryDigest: v.factoryDigest });
    },
    reset: async (name, expect) => {
      calls.push("reset " + name + " @" + expect);
      const f = [...(data.versions[name] ?? [])].reverse().find((x) => x.source === "factory" || x.source === "reset");
      if (f) append(name, { rules: f.rules, digest: f.digest, source: "reset", factoryDigest: f.digest });
    },
    clients: async () => data.clients,
    deleteClient: async (id) => {
      calls.push("client- " + id);
      data.clients = data.clients.filter((c) => c.id !== id);
    },
    keys: async () => data.keys,
    rotateKey: async (alg) => {
      calls.push("rotate " + alg);
    },
    remoteCerts: async () => data.remote,
    revokeRemote: async (name, reason) => {
      calls.push("revoke " + name + " " + reason);
      data.remote = data.remote.map((c) => (c.name === name && !c.revokedAt ? { ...c, revokedAt: 1_766_000_000 } : c));
    },
    sessions: async (user) => {
      calls.push("sessions " + (user ?? ""));
      return data.sessions.filter((s) => s.user === (user ?? "zhu")).sort((a, b) => b.createdAt - a.createdAt);
    },
    revokeSession: async (id) => {
      calls.push("session- " + id);
      if (!data.sessions.some((s) => s.id === id)) throw new Error("AIR-NOTFOUND");
      data.sessions = data.sessions.filter((s) => s.id !== id);
    },
  };
  return self;
}
