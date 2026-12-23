import type { MessageKey } from "../i18n/locale";
import { includesLiteral } from "../primitive/includes-literal";

const BUILTIN = ["admin", "self", "owner", "anonymous", "deny"] as const;
type Builtin = (typeof BUILTIN)[number];

/** 规则编号的结构：builtin/<名>、role/<角色>@<版本>、internal/<主体>；别的原样显示 */
export type RuleId = { kind: "builtin"; name: Builtin } | { kind: "role"; role: string; version: number } | { kind: "internal"; principal: string } | { kind: "other"; raw: string };

export function parseRule(rule: string): RuleId {
  const slash = rule.indexOf("/");
  const source = rule.slice(0, slash);
  const name = rule.slice(slash + 1);
  if (slash > 0 && source === "builtin" && includesLiteral(BUILTIN, name)) return { kind: "builtin", name };
  if (slash > 0 && source === "internal" && name) return { kind: "internal", principal: name };
  const role = slash > 0 && source === "role" ? /^([^@]+)@(\d+)$/.exec(name) : null;
  if (role?.[1] && role[2]) return { kind: "role", role: role[1], version: Number(role[2]) };
  return { kind: "other", raw: rule };
}

/** 规则编号 → 给人看的名字（“内置：管理员”“角色 member 第 3 版”“内部任务 cert-renew”） */
export function ruleLabel(rule: string, t: (key: MessageKey, vars?: Record<string, string | number>) => string): string {
  const r = parseRule(rule);
  switch (r.kind) {
    case "builtin":
      return t(`access.rule.builtin.${r.name}`);
    case "role":
      return t("access.rule.role", { role: r.role, version: r.version });
    case "internal":
      return t("access.rule.internal", { principal: r.principal });
    case "other":
      return r.raw;
  }
}
