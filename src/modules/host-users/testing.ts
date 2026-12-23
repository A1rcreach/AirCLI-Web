import type { HostSSHKey, HostSSHKeyGenerated, HostSshdState, HostUser, HostUsersSource } from "./source";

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

interface TestHostUsersInit {
  users?: HostUser[];
  keys?: Record<string, HostSSHKey[]>;
  sshd?: HostSshdState;
  failOn?: Partial<Record<keyof HostUsersSource, Error>>;
}

export function createTestHostUsersSource(
  init: TestHostUsersInit = {},
): HostUsersSource & { users: HostUser[]; keys: Record<string, HostSSHKey[]>; sshd: HostSshdState; calls: string[] } {
  const users: HostUser[] = structuredClone(init.users ?? []);
  const keys: Record<string, HostSSHKey[]> = structuredClone(init.keys ?? {});
  const sshd: HostSshdState = structuredClone(
    init.sshd ?? {
      settings: { PasswordAuthentication: "no", PermitRootLogin: "prohibit-password" },
      managed: { PasswordAuthentication: "no" },
    },
  );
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
    keys,
    sshd,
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
      calls.push("create " + p.name + " " + p.kind);
      maybeFail("create");
      users.push(hostUser({ name: p.name, kind: p.kind, uid: 1000 + users.length + 1 }));
    },
    async disable(name) {
      calls.push("disable " + name);
      maybeFail("disable");
      editUser(name, (u) => ({ ...u, disabled: true }));
    },
    async enable(name) {
      calls.push("enable " + name);
      maybeFail("enable");
      editUser(name, (u) => ({ ...u, disabled: false }));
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
    async listKeys(user) {
      calls.push("keys.list " + user);
      maybeFail("listKeys");
      return [...(keys[user] ?? [])];
    },
    async addKey(p) {
      calls.push("keys.add " + p.host_user + " " + p.name);
      maybeFail("addKey");
      keys[p.host_user] = [
        ...(keys[p.host_user] ?? []),
        sshKey({ fingerprint: "SHA256:added-" + (keys[p.host_user]?.length ?? 0), name: p.name }),
      ];
    },
    async generateKey(p): Promise<HostSSHKeyGenerated> {
      calls.push("keys.generate " + p.host_user + " " + p.name);
      maybeFail("generateKey");
      const fp = "SHA256:generated-" + p.name;
      keys[p.host_user] = [...(keys[p.host_user] ?? []), sshKey({ fingerprint: fp, name: p.name })];
      return {
        op_id: "op-gen-1",
        fingerprint: fp,
        public_key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGen " + p.name,
        private_key_path: "/var/lib/aircreach/keys/" + p.name,
      };
    },
    async enableKey(p) {
      calls.push("keys.enable " + p.host_user + " " + p.fingerprint);
      maybeFail("enableKey");
      keys[p.host_user] = (keys[p.host_user] ?? []).map((k) => (k.fingerprint === p.fingerprint ? { ...k, status: "active" } : k));
    },
    async disableKey(p) {
      calls.push("keys.disable " + p.host_user + " " + p.fingerprint);
      maybeFail("disableKey");
      keys[p.host_user] = (keys[p.host_user] ?? []).map((k) => (k.fingerprint === p.fingerprint ? { ...k, status: "disabled" } : k));
    },
    async rotateKey(p) {
      calls.push("keys.rotate " + p.host_user + " " + p.old_fingerprint);
      maybeFail("rotateKey");
      keys[p.host_user] = (keys[p.host_user] ?? []).map((k) =>
        k.fingerprint === p.old_fingerprint ? { ...k, fingerprint: "SHA256:rotated-key" } : k,
      );
    },
    async revokeKey(p) {
      calls.push("keys.revoke " + p.host_user + " " + p.fingerprint);
      maybeFail("revokeKey");
      keys[p.host_user] = (keys[p.host_user] ?? []).map((k) => (k.fingerprint === p.fingerprint ? { ...k, status: "revoked" } : k));
    },
    async pruneKeys(user) {
      calls.push("keys.prune " + user);
      maybeFail("pruneKeys");
      keys[user] = (keys[user] ?? []).filter((k) => k.status !== "revoked");
    },
    async showSshd() {
      calls.push("sshd.show");
      maybeFail("showSshd");
      return { settings: { ...sshd.settings }, managed: { ...sshd.managed } };
    },
    async setSshd(p) {
      calls.push("sshd.set " + p.key + "=" + p.value);
      maybeFail("setSshd");
      sshd.settings[p.key] = p.value;
      sshd.managed[p.key] = p.value;
    },
  };
}
