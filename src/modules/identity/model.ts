import type { Account, RoleRule, RoleVersion, ServiceSelector } from "./source";

/** 账号状态：停用优先，其次登录锁定，再次未设密码（还不能登录） */
export type AccountState = "disabled" | "locked" | "no-password" | "active";

export function accountState(a: Account, now: number): AccountState {
  if (a.disabled) return "disabled";
  if (a.lockedUntil > now) return "locked";
  if (!a.password) return "no-password";
  return "active";
}

export interface AccountSearch {
  q?: string;
  role?: string;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

export function parseAccountSearch(raw: Record<string, unknown>): AccountSearch {
  const out: AccountSearch = {};
  const q = str(raw.q);
  const role = str(raw.role);
  if (q) out.q = q;
  if (role) out.role = role;
  return out;
}

export function filterAccounts(all: readonly Account[], s: AccountSearch): Account[] {
  const q = s.q?.toLowerCase();
  return all
    .filter((a) => (!s.role || a.roles.includes(s.role)) && (!q || [a.name, a.host, a.note].some((v) => v.toLowerCase().includes(q))))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** 角色详情的地址参数：?version 查看某个版本，?diff 与哪个版本比较（版本号，或 template = 预置模板的值） */
export interface RoleSearch {
  version?: number;
  diff?: number | "template";
}

const int = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : NaN;
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

export function parseRoleSearch(raw: Record<string, unknown>): RoleSearch {
  const out: RoleSearch = {};
  const version = int(raw.version);
  const diff = raw.diff === "template" ? "template" : int(raw.diff);
  if (version) out.version = version;
  if (diff) out.diff = diff;
  return out;
}

export type CredentialKind = "client" | "key" | "remote";
export const CREDENTIAL_KINDS: readonly CredentialKind[] = ["client", "key", "remote"];

export function parseCredentialSearch(raw: Record<string, unknown>): { kind?: CredentialKind } {
  return CREDENTIAL_KINDS.includes(raw.kind as CredentialKind) && raw.kind !== "client" ? { kind: raw.kind as CredentialKind } : {};
}

export const isCredentialKind = (v: string): v is CredentialKind => CREDENTIAL_KINDS.includes(v as CredentialKind);

const sorted = (xs: readonly string[]) => [...xs].sort();

/** 规则的规范形式（与后端 Canonical 一样：列表排序），用于比较两个版本 */
export function ruleKey(r: RoleRule): string {
  return JSON.stringify([sorted(r.ops), sorted(r.selector.names), sorted(r.selector.homes), sorted(r.selector.runtimes), r.selector.plainOnly]);
}

export interface RulesDiff {
  added: RoleRule[];
  removed: RoleRule[];
  kept: RoleRule[];
  /** 操作名层面的增减（跨规则合并后） */
  opsAdded: string[];
  opsRemoved: string[];
}

/** from → to 的差异：按整条规则比较，另给出操作名的增减（与后端 RoleChange 的口径一致） */
export function diffRules(from: readonly RoleRule[], to: readonly RoleRule[]): RulesDiff {
  const fromKeys = new Set(from.map(ruleKey));
  const toKeys = new Set(to.map(ruleKey));
  const ops = (rs: readonly RoleRule[]) => new Set(rs.flatMap((r) => r.ops));
  const a = ops(from);
  const b = ops(to);
  return {
    added: to.filter((r) => !fromKeys.has(ruleKey(r))),
    removed: from.filter((r) => !toKeys.has(ruleKey(r))),
    kept: to.filter((r) => fromKeys.has(ruleKey(r))),
    opsAdded: [...b].filter((o) => !a.has(o)).sort(),
    opsRemoved: [...a].filter((o) => !b.has(o)).sort(),
  };
}

export interface TemplateState {
  /** 最近一次预置或重置写入的版本：它的规则就是当时的预置模板 */
  baseline: RoleVersion;
  /** 当前规则与预置模板相同 */
  matches: boolean;
  /** 预置模板在 baseline 之后又变了（当前版本记录的模板摘要不同）；重置会采用新模板 */
  templateChanged: boolean;
}

/** 预置模板的值：只有带预置模板的角色（member）有；从版本历史里取，不另造数据 */
export function templateState(current: RoleVersion, history: readonly RoleVersion[]): TemplateState | null {
  if (!current.templateDigest) return null;
  const baseline = [...history].reverse().find((v) => v.source === "managed" || v.source === "reset");
  if (!baseline) return null;
  return { baseline, matches: current.digest === baseline.digest, templateChanged: current.templateDigest !== baseline.digest };
}

export function selectorIsAll(s: ServiceSelector): boolean {
  return s.names.length === 0 && s.homes.length === 0 && s.runtimes.length === 0 && !s.plainOnly;
}
