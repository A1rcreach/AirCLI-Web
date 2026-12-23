import type { HostUser, HostUsersSource } from "./source";
import type { HostSSHKey, HostSSHKeyGenerated, SshKeysSource } from "./ssh-keys-source";
import type { HostSshdState, SshdSource } from "./sshd-source";

export function hostUser(p: Partial<HostUser> = {}): HostUser {
  return {
    name: "alice",
    uid: 1001,
    kind: "human",
    manageable: true,
    login: true,
    shell: "/bin/bash",
    disabled: false,
    has_sudo: false,
    can_shell: true,
    can_sudo: true,
    can_keys: true,
    can_join_group: true,
    groups: ["devs"],
    ...p,
  };
}

export function sshKey(p: Partial<HostSSHKey> = {}): HostSSHKey {
  return {
    fingerprint: "SHA256:abcdef1234567890",
    type: "ssh-ed25519",
    comment: "alice@laptop",
    name: "laptop",
    status: "active",
    live: true,
    managed: true,
    ...p,
  };
}

export function createTestHostUsersSource(
  init: { users?: HostUser[]; failOn?: Partial<Record<keyof HostUsersSource, Error>> } = {},
): HostUsersSource & { users: HostUser[]; calls: string[] } {
  const users: HostUser[] = structuredClone(init.users ?? []);
  const calls: string[] = [];
  const maybeFail = (method: keyof HostUsersSource) => {
    const err = init.failOn?.[method];
    if (err) throw err;
  };
  const editUser = (name: string, f: (u: HostUser) => HostUser) => {
    const idx = users.findIndex((u) => u.name === name);
    const current = idx >= 0 ? users[idx] : undefined;
    if (current) users[idx] = f(current);
  };

  return {
    users,
    calls,
    async list() {
      calls.push("list");
      maybeFail("list");
      return [...users];
    },
    async show(name) {
      calls.push("show " + name);
      maybeFail("show");
      const found = users.find((u) => u.name === name);
      if (!found) throw new Error("user not found: " + name);
      return { ...found };
    },
    async create(p) {
      calls.push(`create ${p.name} ${p.kind}`);
      maybeFail("create");
      users.push(hostUser({ name: p.name, kind: p.kind, uid: 1000 + users.length + 1 }));
    },
    async disable(name) {
      calls.push("disable " + name);
      maybeFail("disable");
      editUser(name, (u) => ({ ...u, disabled: true, login: false, can_sudo: false }));
    },
    async enable(name) {
      calls.push("enable " + name);
      maybeFail("enable");
      editUser(name, (u) => ({ ...u, disabled: false, login: true, can_sudo: true }));
    },
    async remove(name) {
      calls.push("delete " + name);
      maybeFail("remove");
      const idx = users.findIndex((u) => u.name === name);
      if (idx >= 0) users.splice(idx, 1);
    },
    async grantSudo(name) {
      calls.push("sudo.grant " + name);
      maybeFail("grantSudo");
      editUser(name, (u) => ({ ...u, has_sudo: true }));
    },
    async revokeSudo(name) {
      calls.push("sudo.revoke " + name);
      maybeFail("revokeSudo");
      editUser(name, (u) => ({ ...u, has_sudo: false }));
    },
  };
}

export function createTestSshKeysSource(
  init: { keys?: Record<string, HostSSHKey[]>; failOn?: Partial<Record<keyof SshKeysSource, Error>> } = {},
): SshKeysSource & { keys: Record<string, HostSSHKey[]>; calls: string[] } {
  const keys: Record<string, HostSSHKey[]> = structuredClone(init.keys ?? {});
  const calls: string[] = [];
  const maybeFail = (method: keyof SshKeysSource) => {
    const err = init.failOn?.[method];
    if (err) throw err;
  };
  return {
    keys,
    calls,
    async list(user) {
      calls.push("keys.list " + user);
      maybeFail("list");
      return [...(keys[user] ?? [])];
    },
    async add(p) {
      calls.push(`keys.add ${p.host_user} ${p.name}`);
      maybeFail("add");
      keys[p.host_user] = [...(keys[p.host_user] ?? []), sshKey({ name: p.name, fingerprint: "SHA256:new-" + p.name, comment: p.name })];
    },
    async generate(p): Promise<HostSSHKeyGenerated> {
      calls.push(`keys.generate ${p.host_user} ${p.name}`);
      maybeFail("generate");
      const fp = "SHA256:gen-" + p.name;
      keys[p.host_user] = [...(keys[p.host_user] ?? []), sshKey({ name: p.name, fingerprint: fp })];
      return {
        op_id: "op-gen-" + p.name,
        fingerprint: fp,
        public_key: "ssh-ed25519 AAAAC3Nza generated",
        private_key_path: "/var/lib/aircreach/keys/" + p.name,
      };
    },
    async enable(p) {
      calls.push(`keys.enable ${p.host_user} ${p.fingerprint}`);
      maybeFail("enable");
      keys[p.host_user] = (keys[p.host_user] ?? []).map((k) => (k.fingerprint === p.fingerprint ? { ...k, status: "active", live: true } : k));
    },
    async disable(p) {
      calls.push(`keys.disable ${p.host_user} ${p.fingerprint}`);
      maybeFail("disable");
      keys[p.host_user] = (keys[p.host_user] ?? []).map((k) => (k.fingerprint === p.fingerprint ? { ...k, status: "disabled", live: false } : k));
    },
    async rotate(p) {
      calls.push(`keys.rotate ${p.host_user} ${p.old_fingerprint}`);
      maybeFail("rotate");
      keys[p.host_user] = (keys[p.host_user] ?? []).map((k) => (k.fingerprint === p.old_fingerprint ? { ...k, fingerprint: "SHA256:rotated" } : k));
    },
    async revoke(p) {
      calls.push(`keys.revoke ${p.host_user} ${p.fingerprint}`);
      maybeFail("revoke");
      keys[p.host_user] = (keys[p.host_user] ?? []).map((k) => (k.fingerprint === p.fingerprint ? { ...k, status: "revoked", live: false } : k));
    },
    async prune(user) {
      calls.push("keys.prune " + user);
      maybeFail("prune");
      keys[user] = (keys[user] ?? []).filter((k) => k.status !== "revoked");
    },
  };
}

export function createTestSshdSource(
  init: { sshd?: HostSshdState; failOn?: Partial<Record<keyof SshdSource, Error>> } = {},
): SshdSource & { sshd: HostSshdState; calls: string[] } {
  const sshd: HostSshdState = structuredClone(
    init.sshd ?? {
      settings: { PasswordAuthentication: "no", PermitRootLogin: "prohibit-password" },
      managed: { PasswordAuthentication: "no" },
    },
  );
  const calls: string[] = [];
  const maybeFail = (method: keyof SshdSource) => {
    const err = init.failOn?.[method];
    if (err) throw err;
  };
  return {
    sshd,
    calls,
    async show() {
      calls.push("sshd.show");
      maybeFail("show");
      return structuredClone(sshd);
    },
    async set(p) {
      calls.push(`sshd.set ${p.key}=${p.value}`);
      maybeFail("set");
      sshd.settings[p.key] = p.value;
      sshd.managed[p.key] = p.value;
    },
  };
}
