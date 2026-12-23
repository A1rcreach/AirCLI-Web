import { Badge, type BadgeTone } from "../../components/base/Badge";
import { useI18n } from "../../i18n/i18n-context";
import type { Cond, Expr } from "../../contract/contract";
import type { AccountState } from "./model";
import type { RoleRule, VersionSource } from "./source";

const STATE_TONE: Record<AccountState, BadgeTone> = { active: "success", disabled: "neutral", locked: "danger", "no-password": "warning" };

export function AccountStateBadge({ state }: { state: AccountState }) {
  const { t } = useI18n();
  return (
    <Badge tone={STATE_TONE[state]} dot>
      {t(("identity.state." + state) as "identity.state.active")}
    </Badge>
  );
}

export function RoleChips({ roles }: { roles: readonly string[] }) {
  const { t } = useI18n();
  if (!roles.length) return <span className="text-xs text-fg-tertiary">{t("identity.noRoles")}</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {roles.map((r) => (
        <Badge key={r} tone={r === "admin" ? "accent" : "neutral"} mono>
          {r}
        </Badge>
      ))}
    </span>
  );
}

const SOURCE_TONE: Record<string, BadgeTone> = { managed: "info", reset: "info", edit: "neutral", rollback: "warning" };

export function VersionSourceBadge({ source }: { source: VersionSource }) {
  const { t } = useI18n();
  const known = ["managed", "edit", "reset", "rollback"].includes(source);
  return <Badge tone={SOURCE_TONE[source] ?? "neutral"}>{known ? t(("identity.source." + source) as "identity.source.edit") : source}</Badge>;
}

function formatExpr(e: Expr): string {
  if (e.ref) return e.ref;
  if (e.str !== undefined) return e.str;
  if (e.int !== undefined) return String(e.int);
  if (e.bool !== undefined) return String(e.bool);
  return "";
}

function formatCond(c: Cond): string {
  if (c.eq) return `${formatExpr(c.eq.left)}=${formatExpr(c.eq.right)}`;
  if (c.ne) return `${formatExpr(c.ne.left)}!=${formatExpr(c.ne.right)}`;
  if (c.prefix) return `${formatExpr(c.prefix.left)}^=${formatExpr(c.prefix.right)}`;
  if (c.in) return `${formatExpr(c.in.left)} in [${c.in.right.join(",")}]`;
  if (c.contains) return `${formatExpr(c.contains.left)} contains ${formatExpr(c.contains.right)}`;
  if (c.intersects) return `${formatExpr(c.intersects.left)} intersects [${c.intersects.right.join(",")}]`;
  if (c.exists) return `exists(${c.exists})`;
  if (c.lt) return `${formatExpr(c.lt.left)}<${formatExpr(c.lt.right)}`;
  if (c.gt) return `${formatExpr(c.gt.left)}>${formatExpr(c.gt.right)}`;
  if (c.le) return `${formatExpr(c.le.left)}<=${formatExpr(c.le.right)}`;
  if (c.ge) return `${formatExpr(c.ge.left)}>=${formatExpr(c.ge.right)}`;
  if (c.not) return `!(${formatCond(c.not)})`;
  if (c.all?.length) return c.all.map(formatCond).join(" && ");
  if (c.any?.length) return `(${c.any.map(formatCond).join(" || ")})`;
  return JSON.stringify(c);
}

/** 一条规则：效果、操作名、统一条件树与字段 */
export function RuleRow({ rule, tone }: { rule: RoleRule; tone?: "added" | "removed" }) {
  const { t } = useI18n();
  const mark = tone === "added" ? "+" : tone === "removed" ? "−" : "";
  return (
    <li
      className={
        "flex flex-col gap-1 rounded-md border px-3 py-2 " +
        (tone === "added" ? "border-state-success/40 bg-state-success-soft" : tone === "removed" ? "border-state-danger/40 bg-state-danger-soft" : "border-line-subtle bg-inset")
      }
    >
      <span className="flex flex-wrap items-center gap-2 font-mono text-xs leading-5 text-fg">
        {mark ? (
          <span aria-label={t(tone === "added" ? "identity.diff.added" : "identity.diff.removed")} className={tone === "added" ? "text-state-success" : "text-state-danger"}>
            {mark}
          </span>
        ) : null}
        <Badge tone={rule.effect === "deny" ? "danger" : "success"}>{rule.effect === "deny" ? t("identity.rule.deny") : t("identity.rule.allow")}</Badge>
        <span>{rule.ops.join("  ")}</span>
      </span>
      <span className="font-mono text-xs text-fg-secondary">
        {rule.when.length ? rule.when.map(formatCond).join(" · ") : t("identity.selector.all")}
      </span>
      <span className="text-xs text-fg-secondary">
        {rule.fields.all
          ? t("identity.rule.fields.all")
          : (rule.fields.list ?? []).length === 0
            ? t("identity.rule.fields.none")
            : t("identity.rule.fields", { list: (rule.fields.list ?? []).join(", ") })}
      </span>
    </li>
  );
}
