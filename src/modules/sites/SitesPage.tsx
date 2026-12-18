import { SectionHeader } from "../../components/composite/SectionHeader";
import { SearchInput } from "../../components/composite/SearchInput";
import { useState, type ReactNode } from "react";
import { Plus, RefreshCw, Rocket } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { Button } from "../../components/base/Button";
import { ActionButton } from "../../components/composite/ActionButton";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ListDetailContext } from "../../components/composite/list-detail";
import { ResourceView } from "../../components/composite/ResourceView";
import { useRunAction } from "../../components/composite/run-action";
import { useDomainQuery } from "../../api";
import { useSources } from "../../app/sources-context";
import { useNow } from "../../primitive/time";
import { describeCause, useAvailability } from "../../access";
import { useNavigation } from "../../routing";
import { GatewayStatusCard } from "./GatewayStatusCard";
import { PlacedCerts } from "./PlacedCerts";
import { SiteDialog } from "./SiteDialog";
import { UpgradeNote } from "./UpgradeNote";
import { STATUS_POLL_MS, filterSites, type SiteSearch } from "./model";
import type { GatewaySite } from "./source";
import { pickColumns } from "../../components/composite/columns";
import { useSettingValue } from "../../settings";
import { SITE_COLUMNS } from "./settings";

/**
 * /sites：网关（控制服务的子进程）的状态、站点、证书落位。
 * 没有安装、重启、卸载：进程由控制服务监督，崩溃自动退避重启，升级是替换程序文件（UpgradeNote）。
 * 站点的改动只存起来，“应用到网关”才加载（gateway.apply）。详情是子路由，进详情面板。
 */
export function SitesPage({ search, detail }: { search: SiteSearch; detail: ReactNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useSources().gateway;
  const now = useNow(STATUS_POLL_MS);
  const { navigate } = useNavigation();
  const run = useRunAction();
  const status = useDomainQuery(["sites", "status"], (signal) => source.status(signal), { refetchInterval: STATUS_POLL_MS });
  const sites = useDomainQuery(["sites", "list"], (signal) => source.sites(signal));
  const [selected, setSelected] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  const create = useAvailability("gateway.site.set");
  const createReason = create.state === "unavailable" ? describeCause(create.cause, i18n) : undefined;
  const reload = () => {
    status.reload();
    sites.reload();
  };
  const apply = async () => {
    if (await run(() => source.apply(), t("sites.applied"))) reload();
  };
  const setQuery = (q: string) => void navigate({ to: "/sites", search: { ...search, q: q || undefined }, replace: true });

  const columnIds = useSettingValue<readonly string[]>("gateway.columns", SITE_COLUMNS);
  const columns: Column<GatewaySite>[] = pickColumns(columnIds, [
    { key: "name", header: t("sites.col.name"), priority: "primary", cell: (s) => <span className="font-mono text-sm font-medium text-fg">{s.name}</span> },
    { key: "domain", header: t("sites.col.hosts"), priority: "secondary", cell: (s) => <span className="font-mono text-xs text-fg-secondary">{s.hosts.slice(0, 3).join(", ") + (s.hosts.length > 3 ? " +" + (s.hosts.length - 3) : "")}</span> },
    {
      key: "cert",
      header: t("sites.col.cert"),
      priority: "meta",
      cell: (s) => (s.cert ? <span className="font-mono text-xs text-fg-secondary">{s.cert}</span> : <span className="text-xs text-fg-tertiary">{t("sites.noCert")}</span>),
    },
    {
      key: "upstream",
      header: t("sites.col.upstream"),
      priority: "secondary",
      cell: (s) => (
        <span className="flex flex-col font-mono text-xs text-fg-secondary">
          {s.routes.map((r) => (
            <span key={r.path} className="truncate">{r.path + " → " + (r.upstream === "console" ? t("sites.upstream.console") : r.upstream)}</span>
          ))}
        </span>
      ),
    },
  ]);

  const title = t("module.sites");
  return (
    <ListDetailContext.Provider value={{ reload, setSelected }}>
      <PageScaffold
        title={title}
        description={t("module.sites.desc")}
        eyebrow={t("nav.group.edge")}
        regionLabel={title}
        actions={
          <>
            <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={reload}>
              {t("common.refresh")}
            </Button>
            <Button icon={<Plus aria-hidden className="size-3.5" />} unavailableReason={createReason} onClick={() => setDialog(true)}>
              {t("sites.new")}
            </Button>
            <ActionButton op="gateway.apply" variant="primary" icon={<Rocket aria-hidden className="size-3.5" />} question={t("sites.applyQuestion")} onRun={() => void apply()}>
              {t("sites.apply")}
            </ActionButton>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          <ResourceView resource={status}>{(s) => <GatewayStatusCard status={s} now={now} />}</ResourceView>
          <UpgradeNote />
          <section aria-label={t("sites.sites")} className="flex flex-col gap-3">
            <SectionHeader
              title={t("sites.sites")}
              description={t("sites.applyHint")}
              actions={<SearchInput className="w-full narrow:w-72" label={t("common.search")} clearLabel={t("common.search.clear")} value={search.q ?? ""} onChange={setQuery} placeholder={t("sites.filter.placeholder")} />}
            />
            <ResourceView resource={sites}>
              {(all) => (
                <DataTable
                  label={t("sites.table")}
                  columns={columns}
                  rows={filterSites(all, search)}
                  rowKey={(s) => s.name}
                  selectedKey={selected}
                  onSelect={(s) => void navigate({ to: "/sites/$name", params: { name: s.name }, search: { ...search } })}
                  empty={all.length === 0 ? t("sites.empty") : t("audit.emptyFiltered")}
                />
              )}
            </ResourceView>
          </section>
          <ResourceView resource={status}>
            {(s) =>
              s ? (
                <section aria-label={t("sites.placed")} className="flex flex-col gap-3">
                  <div>
                    <h2 className="text-sm font-medium text-fg-secondary">{t("sites.placed")}</h2>
                    <p className="text-xs text-fg-tertiary">{t("sites.placed.desc")}</p>
                  </div>
                  <PlacedCerts certs={s.certs} />
                </section>
              ) : null
            }
          </ResourceView>
        </div>
      </PageScaffold>
      {dialog ? (
        <SiteDialog
          onClose={() => setDialog(false)}
          onDone={(name) => {
            setDialog(false);
            reload();
            void navigate({ to: "/sites/$name", params: { name }, search: { ...search } });
          }}
        />
      ) : null}
      {detail}
    </ListDetailContext.Provider>
  );
}
