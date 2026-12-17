import { Badge, type BadgeTone } from "../../components/base/Badge";
import { useI18n } from "../../i18n/i18n-context";
import type { AccountState } from "./model";
import { selectorIsAll } from "./model";
import type { RoleRule, ServiceSelector, VersionSource } from "./source";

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

export function SelectorText({ selector }: { selector: ServiceSelector }) {
  const { t } = useI18n();
  if (selectorIsAll(selector)) return <span className="text-fg-secondary">{t("identity.selector.all")}</span>;
  const parts = [
    selector.names.length ? t("identity.selector.names", { list: selector.names.join(", ") }) : "",
    selector.homes.length ? t("identity.selector.homes", { list: selector.homes.join(", ") }) : "",
    selector.runtimes.length ? t("identity.selector.runtimes", { list: selector.runtimes.join(", ") }) : "",
    selector.plainOnly ? t("identity.selector.plain") : "",
  ].filter(Boolean);
  return <span className="text-fg-secondary">{parts.join(" · ")}</span>;
}

/** 一条规则：操作名（等宽）+ 服务范围；tone 标出差异视图里的增减 */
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
      <span className="font-mono text-xs leading-5 text-fg">
        {mark ? (
          <span aria-label={t(tone === "added" ? "identity.diff.added" : "identity.diff.removed")} className={"mr-2 " + (tone === "added" ? "text-state-success" : "text-state-danger")}>
            {mark}
          </span>
        ) : null}
        {rule.ops.join("  ")}
      </span>
      <span className="text-xs">
        <SelectorText selector={rule.selector} />
      </span>
    </li>
  );
}
