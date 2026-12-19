import { SearchInput } from "../../components/composite/SearchInput";
import { TabLinks } from "../../components/composite/TabLinks";
import { EmptyState } from "../../components/composite/EmptyState";
import { useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { Globe, LayoutGrid, Plus, RefreshCw, Rocket, Table2 } from "lucide-react";
import * as m from "motion/react-m";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { KpiTile, MetricIcon } from "../../components/visual";
import { SPRING_SNAPPY } from "../../primitive/motion";
import { Button } from "../../components/base/Button";
import { ActionButton } from "../../components/composite/ActionButton";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ListDetailContext } from "../../components/composite/list-detail";
import { ResourceView } from "../../components/composite/ResourceView";
import { KpiGridSkeleton, Skeleton, TableSkeleton } from "../../primitive/loading";
import { useDomainQuery, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useNow } from "../../primitive/time";
import { describeCause, useAvailability } from "../../access";
import { useCurrentHostId, useNavigation } from "../../routing";
import { GatewayStatusCard } from "./GatewayStatusCard";
import { PhaseBadge } from "./labels";
import { SiteTopologyCard } from "./SiteTopologyCard";
import { PlacedCerts } from "./PlacedCerts";
import { SiteDialog } from "./SiteDialog";
import { UpgradeNote } from "./UpgradeNote";
import { STATUS_POLL_MS, filterSites, type SiteSearch } from "./model";
import type { GatewaySite } from "./source";
import { pickColumns } from "../../components/composite/columns";
import { useSettingValue } from "../../settings";
import { SITE_COLUMNS } from "./settings";

type SitesViewMode = "topology" | "table";

/**
 * /sites：紧凑页头 + 吸顶工具栏（拓扑/表格视图切换 + 搜索）+ 网关状态条 + 单一视图呈现站点（不再重复堆叠）。
 */
export function SitesPage({ search, detail }: { search: SiteSearch; detail: ReactNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useSources().gateway;
  const now = useNow(STATUS_POLL_MS);
  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const applySites = useActionMutation({
    mutationFn: () => source.apply(),
    success: () => t("sites.applied"),
    invalidate: [queryKeys.hub.sites.all],
  });
  const status = useDomainQuery(queryKeys.hub.sites.status, (signal) => source.status(signal), { refetchInterval: STATUS_POLL_MS });
  const sites = useDomainQuery(queryKeys.hub.sites.list, (signal) => source.sites(signal));
  const [selected, setSelected] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  const [viewMode, setViewMode] = useState<SitesViewMode>("topology");
  const create = useAvailability("gateway.site.set");
  const createReason = create.state === "unavailable" ? describeCause(create.cause, i18n) : undefined;
  const reload = () => {
    status.reload();
    sites.reload();
  };
  const apply = async () => {
    await applySites.run();
  };
  const setQuery = (q: string) => void navigate({ to: "/hosts/$hostId/sites", params: { hostId }, search: { ...search, q: q || undefined }, replace: true });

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
            <span key={r.path} className="truncate">
              {r.path + " → " + (r.upstream === "console" ? t("sites.upstream.console") : r.upstream)}
            </span>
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
        eyebrow={t("nav.host.sites")}
        regionLabel={title}
        tabs={
          <TabLinks
            variant="underline"
            label={t("nav.host.sites")}
            tabs={[
              { key: "sites", label: t("host.tab.sitesRoutes"), to: "/hosts/$hostId/sites", params: { hostId }, current: true },
              { key: "certificates", label: t("host.tab.certificates"), to: "/hosts/$hostId/sites/certificates", params: { hostId }, current: false },
            ]}
          />
        }
        meta={status.data ? <PhaseBadge phase={status.data.phase} /> : null}
        actions={
          <>
            <Button size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={reload}>
              {t("common.refresh")}
            </Button>
            <Button size="sm" icon={<Plus aria-hidden className="size-3.5" />} unavailableReason={createReason} onClick={() => setDialog(true)}>
              {t("sites.new")}
            </Button>
            <ActionButton op="gateway.apply" variant="primary" icon={<Rocket aria-hidden className="size-3.5" />} question={t("sites.applyQuestion")} onRun={() => void apply()}>
              {t("sites.apply")}
            </ActionButton>
          </>
        }
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-3">
              <div role="group" aria-label={t("sites.sites")} className="inline-flex rounded-lg border border-line-subtle bg-inset p-0.5">
                <button
                  type="button"
                  aria-pressed={viewMode === "topology"}
                  onClick={() => setViewMode("topology")}
                  className={clsx(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors",
                    viewMode === "topology" ? "bg-(--card-bg) font-medium text-fg shadow-(--card-shadow)" : "text-fg-tertiary hover:text-fg",
                  )}
                >
                  <LayoutGrid aria-hidden className="size-3.5" />
                  {t("sites.topology")}
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "table"}
                  onClick={() => setViewMode("table")}
                  className={clsx(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors",
                    viewMode === "table" ? "bg-(--card-bg) font-medium text-fg shadow-(--card-shadow)" : "text-fg-tertiary hover:text-fg",
                  )}
                >
                  <Table2 aria-hidden className="size-3.5" />
                  {t("sites.table")}
                </button>
              </div>
              <span className="hidden text-xs text-fg-tertiary compact:inline">{t("sites.applyHint")}</span>
            </div>
            <SearchInput
              className="w-full narrow:w-72"
              label={t("common.search")}
              clearLabel={t("common.search.clear")}
              value={search.q ?? ""}
              onChange={setQuery}
              placeholder={t("sites.filter.placeholder")}
            />
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          {sites.data ? (
            <m.section
              aria-label={t("sites.sites")}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_SNAPPY}
              className="grid grid-cols-2 gap-2.5 narrow:grid-cols-4"
            >
              <KpiTile
                label={t("sites.sites")}
                value={sites.data.length}
                icon="sites"
                iconTinted
              />
              <KpiTile
                label={t("sites.col.cert")}
                value={sites.data.filter((s) => Boolean(s.cert)).length}
                tone={sites.data.length > 0 && sites.data.every((s) => Boolean(s.cert)) ? "success" : "accent"}
                icon="certificates"
                iconTinted
                meter={sites.data.length > 0 ? { value: (sites.data.filter((s) => Boolean(s.cert)).length / sites.data.length) * 100, tone: "success" } : undefined}
              />
              <KpiTile
                label={t("sites.placed")}
                value={status.data?.certs.length ?? 0}
                icon="security"
                iconTinted
              />
              <KpiTile
                label={t("sites.col.routes")}
                value={sites.data.reduce((sum, s) => sum + s.routes.length, 0)}
                icon="network"
                iconTinted
              />
            </m.section>
          ) : sites.isPending ? (
            <KpiGridSkeleton count={4} columns={4} label={t("common.loading")} />
          ) : null}
          <ResourceView
            resource={status}
            skeleton={<Skeleton className="h-24 w-full rounded-(--card-radius)" label={t("common.loading")} />}
          >
            {(s) => <GatewayStatusCard status={s} now={now} />}
          </ResourceView>

          <section aria-label={t("sites.sites")} className="flex flex-col gap-3">
            <ResourceView
              resource={sites}
              skeleton={<TableSkeleton rows={6} columns={5} label={t("common.loading")} />}
            >
              {(all) => {
                const filtered = filterSites(all, search);
                const placedList = status.data?.certs ?? [];
                if (viewMode === "table") {
                  return (
                    <DataTable
                      label={t("sites.table")}
                      columns={columns}
                      rows={filtered}
                      rowKey={(s) => s.name}
                      selectedKey={selected}
                      onSelect={(s) => void navigate({ to: "/hosts/$hostId/sites/$name", params: { hostId, name: s.name }, search: { ...search } })}
                      empty={all.length === 0 ? t("sites.empty") : t("audit.emptyFiltered")}
                    />
                  );
                }
                if (filtered.length === 0) {
                  return <EmptyState icon={<Globe className="size-5" />} title={all.length === 0 ? t("sites.empty") : t("audit.emptyFiltered")} />;
                }
                return (
                  <div className="stagger grid grid-cols-1 gap-3">
                    {filtered.map((site) => (
                      <SiteTopologyCard
                        key={site.name}
                        site={site}
                        placedCert={placedList.find((c) => c.name === site.cert)}
                        selected={selected === site.name}
                        onSelect={() => void navigate({ to: "/hosts/$hostId/sites/$name", params: { hostId, name: site.name }, search: { ...search } })}
                      />
                    ))}
                  </div>
                );
              }}
            </ResourceView>
          </section>

          <ResourceView resource={status}>
            {(s) =>
              s ? (
                <section aria-label={t("sites.placed")} className="flex flex-col gap-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-medium text-fg-secondary"><MetricIcon kind="certificates" tinted size="xs" />{t("sites.placed")}</h2>
                    <p className="text-xs text-fg-tertiary">{t("sites.placed.desc")}</p>
                  </div>
                  <PlacedCerts certs={s.certs} />
                </section>
              ) : null
            }
          </ResourceView>

          <UpgradeNote />
        </div>
      </PageScaffold>
      {dialog ? (
        <SiteDialog
          onClose={() => setDialog(false)}
          onDone={(name) => {
            setDialog(false);
            void navigate({ to: "/hosts/$hostId/sites/$name", params: { hostId, name }, search: { ...search } });
          }}
        />
      ) : null}
      {detail}
    </ListDetailContext.Provider>
  );
}
