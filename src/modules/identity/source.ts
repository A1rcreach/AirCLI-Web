import type { CtlTransport } from "../../ctl";

/** 账号（identity.account.list；从不带密码或 TOTP 密钥） */
export interface Account {
  name: string;
  roles: readonly string[];
  host: string;
  hostUid: number | null;
  disabled: boolean;
  password: boolean;
  totp: boolean;
  /** 登录失败锁定到何时（Unix 秒；0 = 未锁定） */
  lockedUntil: number;
  note: string;
  createdAt: number;
}

export interface NewAccount {
  name: string;
  roles: readonly string[];
  host?: string;
  note?: string;
}

/** 角色的服务范围；全空表示所有服务 */
export interface ServiceSelector {
  names: readonly string[];
  kinds: readonly string[];
  plainOnly: boolean;
}

export interface RoleRule {
  ops: readonly string[];
  selector: ServiceSelector;
}

/** 角色（policy.show）：admin 锁死、没有版本（version = 0）；user 有出厂模板；其余自定义 */
export interface Role {
  name: string;
  builtin: boolean;
  note: string;
  version: number;
  createdBy: string;
  createdAt: number;
}

export type VersionSource = "factory" | "edit" | "reset" | "rollback" | string;

/** 角色的一个不可变版本；改动只追加版本、移动指针 */
export interface RoleVersion {
  role: string;
  version: number;
  rules: readonly RoleRule[];
  digest: string;
  source: VersionSource;
  /** 写入这个版本时出厂模板的摘要（只有 user 有） */
  factoryDigest: string;
  createdBy: string;
  createdAt: number;
}

export interface RoleDetail {
  role: Role;
  /** null：admin（锁死，拥有一切，没有版本） */
  current: RoleVersion | null;
}

export interface OidcClient {
  id: string;
  signAlg: string;
  public: boolean;
  redirectUris: readonly string[];
  account: string;
  note: string;
  createdBy: string;
  createdAt: number;
}

export interface OidcKey {
  id: string;
  alg: string;
  current: boolean;
  createdAt: number;
  /** 退役时刻（不是当前密钥时才有） */
  retireAt: number;
}

export interface RemoteCert {
  name: string;
  generation: number;
  serial: string;
  notAfter: number;
  revokedAt: number;
  /** 证书 DER 的 SHA-256（十六进制） */
  fingerprint: string;
  /** PEM：证书 + CA 证书 */
  certificate: string;
}

/** 登录会话：网页登录和远程 CLI 的令牌各一个；令牌本身不下发 */
export interface Session {
  id: string;
  user: string;
  /** 入口：web、cli-remote、oidc… */
  via: string;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
  /** 发出这次请求的就是这个会话 */
  current: boolean;
}

export const SIGN_ALGS = ["EdDSA", "ES256", "RS256"] as const;

/** 身份模块的数据源：账号、角色版本、OIDC 客户端与签名密钥、远程 CLI 证书（admin-only），以及登录会话（自己的或 admin）。 */
export interface IdentitySource {
  accounts(signal?: AbortSignal): Promise<readonly Account[]>;
  createAccount(a: NewAccount): Promise<void>;
  deleteAccount(name: string): Promise<void>;
  setDisabled(name: string, disabled: boolean): Promise<void>;
  addRole(name: string, role: string): Promise<void>;
  removeRole(name: string, role: string): Promise<void>;

  roles(signal?: AbortSignal): Promise<readonly Role[]>;
  role(name: string, signal?: AbortSignal): Promise<RoleDetail>;
  /** 全部版本，旧的在前 */
  history(name: string, signal?: AbortSignal): Promise<readonly RoleVersion[]>;
  rollback(name: string, to: number, expectVersion: number): Promise<void>;
  reset(name: string, expectVersion: number): Promise<void>;

  clients(signal?: AbortSignal): Promise<readonly OidcClient[]>;
  deleteClient(id: string): Promise<void>;
  keys(signal?: AbortSignal): Promise<readonly OidcKey[]>;
  rotateKey(alg: string): Promise<void>;
  remoteCerts(signal?: AbortSignal): Promise<readonly RemoteCert[]>;
  /** 吊销 name 的当前证书；理由必填（1–200 字符） */
  revokeRemote(name: string, reason: string): Promise<void>;

  /** 登录会话，新的在前；user 空是自己的，看别人的要 admin */
  sessions(user: string | undefined, signal?: AbortSignal): Promise<readonly Session[]>;
  /** 结束一个会话：它的令牌从下一个请求起被拒 */
  revokeSession(id: string): Promise<void>;
}

interface WireAccount { name: string; roles: string[] | null; host?: string; host_uid?: number; disabled: boolean; password: boolean; totp: boolean; locked_until?: number; note?: string; created_at: number }
interface WireSelector { names: string[] | null; kinds: string[] | null; plain_only: boolean }
interface WireRule { ops: string[] | null; selector: WireSelector }
interface WireRole { name: string; builtin: boolean; note: string; version: number; created_by: string; created_at: number }
interface WireVersion { role: string; version: number; rules: WireRule[] | null; digest: string; source: string; factory_digest: string; created_by: string; created_at: number }
interface WireClient { id: string; sign_alg: string; public: boolean; redirect_uris?: string[] | null; account?: string; note?: string; created_by: string; created_at: number }
interface WireKey { id: string; alg: string; current: boolean; created_at: number; retire_at?: number }
/** cert.remote.list 的记录就是链路 CA 的 LinkCert，link 为 remote/<名字> */
interface WireSession { id: string; user: string; via: string; created_at: number; last_seen_at: number; expires_at: number; current: boolean }
interface WireRemote { link: string; generation: number; serial: string; not_after: number; revoked_at?: number; fingerprint: string; certificate: string }

const toSession = (s: WireSession): Session => ({ id: s.id, user: s.user, via: s.via, createdAt: s.created_at, lastSeenAt: s.last_seen_at, expiresAt: s.expires_at, current: s.current });

const REMOTE_PREFIX = "remote/";

const toAccount = (a: WireAccount): Account => ({ name: a.name, roles: a.roles ?? [], host: a.host ?? "", hostUid: a.host ? (a.host_uid ?? null) : null, disabled: a.disabled, password: a.password, totp: a.totp, lockedUntil: a.locked_until ?? 0, note: a.note ?? "", createdAt: a.created_at });
const toRule = (r: WireRule): RoleRule => ({ ops: r.ops ?? [], selector: { names: r.selector.names ?? [], kinds: r.selector.kinds ?? [], plainOnly: r.selector.plain_only } });
const toRole = (r: WireRole): Role => ({ name: r.name, builtin: r.builtin, note: r.note, version: r.version, createdBy: r.created_by, createdAt: r.created_at });
const toVersion = (v: WireVersion): RoleVersion => ({ role: v.role, version: v.version, rules: (v.rules ?? []).map(toRule), digest: v.digest, source: v.source, factoryDigest: v.factory_digest, createdBy: v.created_by, createdAt: v.created_at });
const toClient = (c: WireClient): OidcClient => ({ id: c.id, signAlg: c.sign_alg, public: c.public, redirectUris: c.redirect_uris ?? [], account: c.account ?? "", note: c.note ?? "", createdBy: c.created_by, createdAt: c.created_at });
const toKey = (k: WireKey): OidcKey => ({ id: k.id, alg: k.alg, current: k.current, createdAt: k.created_at, retireAt: k.retire_at ?? 0 });
const toRemote = (c: WireRemote): RemoteCert => ({ name: c.link.startsWith(REMOTE_PREFIX) ? c.link.slice(REMOTE_PREFIX.length) : c.link, generation: c.generation, serial: c.serial, notAfter: c.not_after, revokedAt: c.revoked_at ?? 0, fingerprint: c.fingerprint, certificate: c.certificate });

export function createCtlIdentitySource(transport: CtlTransport): IdentitySource {
  const read = async <T>(op: string, params: object, signal?: AbortSignal) => (await transport.call<T>(op, params, { signal })).result;
  const write = async (op: string, params: object) => void (await transport.call(op, params));
  return {
    accounts: async (signal) => ((await read<WireAccount[] | null>("identity.account.list", {}, signal)) ?? []).map(toAccount),
    createAccount: (a) => write("identity.account.create", { name: a.name, roles: a.roles, ...(a.host ? { host: a.host } : {}), ...(a.note ? { note: a.note } : {}) }),
    deleteAccount: (name) => write("identity.account.delete", { name }),
    setDisabled: (name, disabled) => write(disabled ? "identity.account.disable" : "identity.account.enable", { name }),
    addRole: (name, role) => write("identity.account.role.add", { name, role }),
    removeRole: (name, role) => write("identity.account.role.remove", { name, role }),

    roles: async (signal) => ((await read<{ roles: WireRole[] | null }>("policy.show", {}, signal)).roles ?? []).map(toRole),
    role: async (name, signal) => {
      const r = await read<{ role: WireRole; current: WireVersion | null }>("policy.role.show", { name }, signal);
      return { role: toRole(r.role), current: r.current ? toVersion(r.current) : null };
    },
    history: async (name, signal) => ((await read<{ versions: WireVersion[] | null }>("policy.role.history", { name }, signal)).versions ?? []).map(toVersion),
    rollback: (name, to, expectVersion) => write("policy.role.rollback", { name, to, expect_version: expectVersion }),
    reset: (name, expectVersion) => write("policy.role.reset", { name, expect_version: expectVersion }),

    clients: async (signal) => ((await read<WireClient[] | null>("identity.oidc.client.list", {}, signal)) ?? []).map(toClient),
    deleteClient: (id) => write("identity.oidc.client.delete", { name: id }),
    keys: async (signal) => ((await read<WireKey[] | null>("identity.oidc.key.list", {}, signal)) ?? []).map(toKey),
    rotateKey: (alg) => write("identity.oidc.key.rotate", { alg }),
    remoteCerts: async (signal) => ((await read<{ certs: WireRemote[] | null }>("cert.remote.list", {}, signal)).certs ?? []).map(toRemote),
    revokeRemote: (name, reason) => write("cert.remote.revoke", { name, reason }),

    sessions: async (user, signal) => ((await read<{ sessions: WireSession[] | null }>("identity.session.list", user ? { user } : {}, signal)).sessions ?? []).map(toSession),
    revokeSession: (id) => write("identity.session.revoke", { id }),
  };
}
