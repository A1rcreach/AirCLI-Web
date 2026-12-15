import type { Decision, EffectivePermissions, GlobalAllow, OriginKind, PermissionItem, PermissionRecord, PluginManifest } from "./model";

export function itemKey(item: PermissionItem): string {
  return item.kind === "origin" ? `origin:${item.origin}` : item.kind;
}

/** 清单里声明的全部权限项。 */
export function declaredItems(m: PluginManifest): PermissionItem[] {
  const out: PermissionItem[] = [];
  for (const kind of ["sandbox.forms", "sandbox.popups", "inspector"] as const) {
    const p = m.permissions[kind];
    if (p) out.push({ kind, reason: p.reason });
  }
  for (const o of m.permissions.origins ?? []) out.push({ kind: "origin", origin: o.origin, kinds: o.kinds, reason: o.reason });
  return out;
}

const ORIGIN = /^(https|wss):\/\/[a-z0-9.-]+(:\d+)?$|^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** 清单合法性：origin 必须是具体的 https / wss（回环可 http），不许通配符和路径，reason 必填。返回问题列表。 */
export function validateManifest(m: PluginManifest): string[] {
  const problems: string[] = [];
  for (const item of declaredItems(m)) {
    if (!item.reason.trim()) problems.push(`${itemKey(item)}: 缺少 reason`);
    if (item.kind === "origin") {
      if (!ORIGIN.test(item.origin)) problems.push(`${item.origin}: 必须是具体 origin（https / wss，回环可 http），不许通配符和路径`);
      if (item.kinds.length === 0) problems.push(`${item.origin}: 至少一种用途`);
    }
  }
  return problems;
}

export interface DiffEntry {
  item: PermissionItem;
  /** 已批准 origin 多出的用途（只有这部分需要决定） */
  addedKinds?: readonly OriginKind[];
  /** 不变项沿用的原决定 */
  decision?: Decision;
}

export interface PermissionDiff {
  added: DiffEntry[];
  revoked: DiffEntry[];
  unchanged: DiffEntry[];
}

/**
 * 安装、升级、回滚共用的差异（总计划 §5.6.4 差异规则）：新的项、或已批准 origin 多了用途 → 需要决定；
 * 新版本不再声明或用途变少 → 将收回；不变 → 沿用原决定（拒绝的仍是拒绝）。首装时 current 为空，全部是新增。
 */
export function diffPermissions(current: PluginManifest | undefined, records: readonly PermissionRecord[], next: PluginManifest): PermissionDiff {
  const before = new Map((current ? declaredItems(current) : []).map((i) => [itemKey(i), i]));
  const rec = new Map(records.map((r) => [r.item, r]));
  const diff: PermissionDiff = { added: [], revoked: [], unchanged: [] };
  for (const item of declaredItems(next)) {
    const key = itemKey(item);
    const old = before.get(key);
    const r = rec.get(key);
    if (!old || !r) {
      diff.added.push({ item });
      continue;
    }
    if (item.kind === "origin" && old.kind === "origin") {
      const extra = item.kinds.filter((k) => !old.kinds.includes(k));
      const fewer = old.kinds.filter((k) => !item.kinds.includes(k));
      if (extra.length > 0 && r.decision === "granted") {
        diff.added.push({ item, addedKinds: extra });
        continue;
      }
      if (fewer.length > 0) diff.revoked.push({ item: { ...old, kinds: fewer } });
    }
    diff.unchanged.push({ item, decision: r.decision });
  }
  const nextKeys = new Set(declaredItems(next).map(itemKey));
  for (const [key, item] of before) if (!nextKeys.has(key)) diff.revoked.push({ item });
  return diff;
}

/** 有效权限 = 已授予 ∩ 管理员全局允许 ∩ 当前版本声明。 */
export function effectivePermissions(m: PluginManifest, records: readonly PermissionRecord[], allow: GlobalAllow): EffectivePermissions {
  const rec = new Map(records.map((r) => [r.item, r]));
  const granted = (key: string) => rec.get(key)?.decision === "granted";
  const declared = declaredItems(m);
  const has = (kind: string) => declared.some((i) => i.kind === kind) && granted(kind);
  const origins = allow.externalOrigins
    ? declared.flatMap((i) => {
        if (i.kind !== "origin" || !granted(itemKey(i))) return [];
        const grantedKinds = rec.get(itemKey(i))?.kinds ?? i.kinds;
        const kinds = i.kinds.filter((k) => grantedKinds.includes(k));
        return kinds.length ? [{ origin: i.origin, kinds }] : [];
      })
    : [];
  return { forms: allow.forms && has("sandbox.forms"), popups: allow.popups && has("sandbox.popups"), inspector: allow.inspector && has("inspector"), origins };
}

/** iframe 的 sandbox 属性：永远有 allow-scripts，永远没有 allow-same-origin 与 allow-top-navigation。 */
export function sandboxAttribute(e: EffectivePermissions): string {
  return ["allow-scripts", e.forms && "allow-forms", e.popups && "allow-popups"].filter(Boolean).join(" ");
}

/** 插件资源的 CSP：固定下限，外部来源只按已生效的用途进入对应指令；script-src 永远只有 'self'。 */
export function contentSecurityPolicy(e: EffectivePermissions): string {
  const of = (kind: OriginKind) => e.origins.filter((o) => o.kinds.includes(kind)).map((o) => o.origin);
  const list = (values: string[], base: string[] = []) => ([...base, ...values].length ? [...base, ...values].join(" ") : "'none'");
  const media = of("media");
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    `img-src ${list(media, ["'self'"])}`,
    `font-src ${list(media, ["'self'"])}`,
    `media-src ${list(media)}`,
    `connect-src ${list(of("connect"))}`,
    `frame-src ${list(of("frame"))}`,
    `form-action ${e.forms ? list(of("connect")) : "'none'"}`,
  ].join("; ");
}

/** 风险等级由宿主按权限类型决定，插件改不了：sandbox.popups 与带 connect / frame 的 origin 为高风险。 */
export function isHighRisk(item: PermissionItem): boolean {
  return item.kind === "sandbox.popups" || (item.kind === "origin" && item.kinds.some((k) => k === "connect" || k === "frame"));
}

/** 该项所属类别是否被管理员全局禁止。 */
export function globallyBlocked(item: PermissionItem, allow: GlobalAllow): boolean {
  switch (item.kind) {
    case "sandbox.forms":
      return !allow.forms;
    case "sandbox.popups":
      return !allow.popups;
    case "inspector":
      return !allow.inspector;
    case "origin":
      return !allow.externalOrigins;
  }
}
