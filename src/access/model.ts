/**
 * 权限模型在前端的投影。真实判定在 CTL 服务；这里只用于界面呈现“可用 / 不可用及原因”。
 * 网页与 CLI 地位相同：权限跟账号走，不跟入口走。唯一的入口差异是“只读模式”，它只对网页生效。
 */
export type Permission = string;

export type RoleKind = "admin" | "default" | "custom";

export interface Role {
  id: string;
  name: string;
  kind: RoleKind;
  /** admin 锁死；默认角色可改可重置；自定义角色自由 */
  locked: boolean;
  /** 默认角色的当前版本号，如 "member@v3"；出厂版本为 factory-v1 */
  version?: string;
  permissions: readonly Permission[];
}

export interface Session {
  account: string;
  roles: readonly Role[];
  /** web.read_only：只影响网页 */
  webReadOnly: boolean;
  connected: boolean;
}

export interface Action {
  permission: Permission;
  /** 写操作受只读模式约束 */
  write: boolean;
  /** 目标是否为锁定对象（例如修改 admin 角色） */
  targetLocked?: boolean;
}

export type DenialReason =
  | { kind: "offline" }
  | { kind: "read-only" }
  | { kind: "locked" }
  | { kind: "missing-permission"; permission: Permission; roles: readonly string[] };

export type Decision =
  | { allowed: true; grantedBy: readonly string[] }
  | { allowed: false; reason: DenialReason };

/** 多角色权限取并集；admin 拥有全部权限。判定顺序：连接 → 锁定 → 只读 → 权限。 */
export function decide(session: Session, action: Action): Decision {
  if (!session.connected) return { allowed: false, reason: { kind: "offline" } };
  if (action.targetLocked) return { allowed: false, reason: { kind: "locked" } };
  if (action.write && session.webReadOnly) return { allowed: false, reason: { kind: "read-only" } };
  const grantedBy = session.roles
    .filter((role) => role.kind === "admin" || role.permissions.includes(action.permission))
    .map((role) => role.name);
  if (grantedBy.length > 0) return { allowed: true, grantedBy };
  return {
    allowed: false,
    reason: { kind: "missing-permission", permission: action.permission, roles: session.roles.map((r) => r.name) },
  };
}

/** 并集后的有效权限集合（admin 用 "*" 表示全部） */
export function effectivePermissions(roles: readonly Role[]): ReadonlySet<Permission> {
  if (roles.some((r) => r.kind === "admin")) return new Set(["*"]);
  return new Set(roles.flatMap((r) => r.permissions));
}
