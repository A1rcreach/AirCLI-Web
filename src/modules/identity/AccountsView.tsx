import { FilterBar } from "../../components/composite/FilterBar";
import { StatBand } from "../../components/composite/StatBand";
import { SearchInput } from "../../components/composite/SearchInput";
import { useState, type ReactNode } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";

import { Button } from "../../components/base/Button";
import { Select } from "../../components/base/Select";
import { Badge } from "../../components/base/Badge";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import { ListDetailContext } from "../../components/composite/list-detail";
import { useDomainQuery, queryKeys } from "../../api";
import { useSources } from "../../ports";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { Time } from "../../domain-ui/composite/Time";
import { describeCause, useAvailability } from "../../access";
import { useNavigation } from "../../navigation";
import { CreateAccountDialog } from "./CreateAccountDialog";
import { IdentityScaffold } from "./IdentityScaffold";
import { AccountStateBadge, RoleChips } from "./labels";
import { accountState, filterAccounts, type AccountSearch } from "./model";
import type { Account } from "./source";
import { pickColumns } from "../../components/composite/columns";
import { useSettingValue } from "../../settings";
import { ACCOUNT_COLUMNS } from "./settings";

const ALL = "all";

/** /identity/accounts：账号表（identity.account.list）；角色取并集，绑定的本机账号决定本机资源归属。 */
export function AccountsView({ search, detail }: { search: AccountSearch; detail: ReactNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useSources().identity;
  const now = useNow();
  const { navigate } = useNavigation();
  const accounts = useDomainQuery(queryKeys.hub.identity.accounts, (signal) => source.accounts(signal));
  const [selected, setSelected] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const create = useAvailability("identity.account.create");
  const setSearch = (patch: Partial<AccountSearch>) => void navigate({ to: "/governance/identity/accounts", search: { ...search, ...patch }, replace: true });

  const columnIds = useSettingValue<readonly string[]>("identity.columns", ACCOUNT_COLUMNS);
  const columns: Column<Account>[] = pickColumns(columnIds, [
    {
      key: "name",
      header: t("identity.col.account"),
      priority: "primary",
      cell: (a) => (
        <span className="flex flex-col">
          <span className="font-medium text-fg">{a.name}</span>
          {a.note ? <span className="text-xs text-fg-tertiary">{a.note}</span> : null}
        </span>
      ),
    },
    { key: "roles", header: t("identity.col.roles"), priority: "secondary", cell: (a) => <RoleChips roles={a.roles} /> },
    { key: "host", header: t("identity.col.host"), priority: "omit", cell: (a) => (a.host ? <span className="font-mono text-xs text-fg-secondary">{a.host + (a.hostUid !== null ? " · uid " + a.hostUid : "")}</span> : <span className="text-fg-tertiary">—</span>) },
    { key: "totp", header: t("identity.col.totp"), priority: "meta", cell: (a) => (a.totp ? <Badge tone="success">{t("identity.totp.on")}</Badge> : <span className="text-xs text-fg-tertiary">{t("identity.totp.off")}</span>) },
    { key: "disabled", header: t("identity.col.state"), priority: "meta", cell: (a) => <AccountStateBadge state={accountState(a, now)} /> },
    { key: "locked_until", header: t("identity.col.lockedUntil"), priority: "omit", cell: (a) => (a.lockedUntil > now ? <Time ts={unixSeconds(a.lockedUntil)} now={now} className="whitespace-nowrap font-mono text-xs text-fg-secondary" /> : <span className="text-fg-tertiary">—</span>) },
    { key: "created_at", header: t("identity.col.created"), priority: "omit", cell: (a) => <Time ts={unixSeconds(a.createdAt)} now={now} className="whitespace-nowrap font-mono text-xs text-fg-tertiary" /> },
  ]);

  return (
    <ListDetailContext.Provider value={{ reload: accounts.reload, setSelected }}>
      <IdentityScaffold
        section="accounts"
        actions={
          <>
            <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={accounts.reload}>
              {t("common.refresh")}
            </Button>
            <Button variant="primary" icon={<Plus aria-hidden className="size-3.5" />} unavailableReason={create.state === "unavailable" ? describeCause(create.cause, i18n) : undefined} onClick={() => setCreateOpen(true)}>
              {t("identity.create.open")}
            </Button>
          </>
        }
      >
        <ResourceView resource={accounts}>
          {(all) => {
            const roles = [...new Set(all.flatMap((a) => a.roles))].sort();
            const enabled = all.filter((a) => !a.disabled).length;
            const disabled = all.length - enabled;
            const stats = [
              { key: "total", label: t("identity.accounts"), value: all.length, tone: "text-fg" },
              { key: "enabled", label: t("identity.enabled"), value: enabled, tone: "text-state-success" },
              { key: "disabled", label: t("identity.disabled"), value: disabled, tone: disabled > 0 ? "text-state-warning" : "text-fg-tertiary" },
              { key: "roles", label: t("identity.roles"), value: roles.length, tone: "text-accent-fg" },
            ];
            return (
              <div className="flex flex-col gap-4">
                <StatBand label={t("identity.accounts")} stats={stats} panelTone="glass" className="hairline-top rounded-xl shadow-floating" />
                <FilterBar label={t("common.filter.label")} search={<SearchInput label={t("common.search")} clearLabel={t("common.search.clear")} value={search.q ?? ""} onChange={(q) => setSearch({ q: q || undefined })} placeholder={t("identity.filter.qPlaceholder")} />}>
                  <Select variant="filter" label={t("identity.col.roles")} value={search.role ?? ALL} onValueChange={(v) => setSearch({ role: v === ALL ? undefined : v })} options={[{ value: ALL, label: t("audit.filter.all") }, ...roles.map((r) => ({ value: r, label: r }))]} />
                </FilterBar>
                <DataTable
                  label={t("identity.accounts")}
                  columns={columns}
                  rows={filterAccounts(all, search)}
                  rowKey={(a) => a.name}
                  selectedKey={selected}
                  rowTone={(a) => (a.disabled ? "muted" : undefined)}
                  onSelect={(a) => void navigate({ to: "/governance/identity/accounts/$account", params: { account: a.name }, search: { ...search } })}
                  empty={all.length ? t("audit.emptyFiltered") : t("identity.accounts.empty")}
                />
              </div>
            );
          }}
        </ResourceView>
      </IdentityScaffold>
      <CreateAccountDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onDone={(name) => {
          setCreateOpen(false);
          accounts.reload();
          void navigate({ to: "/governance/identity/accounts/$account", params: { account: name }, search: { ...search } });
        }}
      />
      {detail}
    </ListDetailContext.Provider>
  );
}
