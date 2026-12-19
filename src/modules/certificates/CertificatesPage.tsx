import { FilterBar } from "../../components/composite/FilterBar";
import { SearchInput } from "../../components/composite/SearchInput";
import { useState, type ReactNode } from "react";
import { Plus, RefreshCw } from "lucide-react";
import * as m from "motion/react-m";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { Button } from "../../components/base/Button";
import { Select } from "../../components/base/Select";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { TableSkeleton } from "../../primitive/loading";
import { ListDetailContext } from "../../components/composite/list-detail";
import { TabLinks } from "../../components/composite/TabLinks";
import { useDomainQuery, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useNow } from "../../primitive/time";
import { daysUntil } from "../../i18n/format";
import { SPRING_SNAPPY } from "../../primitive/motion";
import { HairlineMeter, KpiTile, type HairlineMeterTone } from "../../components/visual";
import { describeCause, useAvailability } from "../../access";
import { useCurrentHostId, useNavigation } from "../../routing";
import { AcmeDialog } from "./AcmeDialog";
import { ExpiryTimeline } from "./ExpiryTimeline";
import { ExpiryBadge } from "./labels";
import { ChannelCertsView } from "./ChannelCertsView";
import { EXPIRING } from "./search";
import { certKindLabel, expiryTier, filterCerts, type CertSearch } from "./model";
import type { SiteCert } from "./source";
import { pickColumns } from "../../components/composite/columns";
import { useSettingValue } from "../../settings";
import { CERT_COLUMNS } from "./settings";

const ALL = "all";

/**
 * /certificates：紧凑页头 + 吸顶 Tab/筛选栏 + 横向到期态势带 + 主证书表首屏直出。
 * ?view=channel 是内部通道 CA 与控制服务内部通道证书（ChannelCertsView）。
 */
export function CertificatesPage({ search, detail }: { search: CertSearch; detail: ReactNode }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const source = useSources().certs;
  const now = useNow();
  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const certs = useDomainQuery(queryKeys.hub.certs.list, (signal) => source.list(signal));
  const [acmeOpen, setAcmeOpen] = useState(false);
  const acme = useAvailability("cert.acme");
  const acmeReason = acme.state === "unavailable" ? describeCause(acme.cause, i18n) : undefined;
  const setSearch = (patch: Partial<CertSearch>) => void navigate({ to: "/hosts/$hostId/sites/certificates", params: { hostId }, search: { ...search, ...patch }, replace: true });
  const [selected, setSelected] = useState<string | null>(null);

  const columnIds = useSettingValue<readonly string[]>("cert.columns", CERT_COLUMNS);
  const columns: Column<SiteCert>[] = pickColumns(columnIds, [
    { key: "name", header: t("cert.col.name"), priority: "primary", cell: (c) => <span className="font-mono text-sm font-medium text-fg">{c.name}</span> },
    { key: "kind", header: t("cert.col.kind"), priority: "omit", className: "whitespace-nowrap", cell: (c) => <span className="whitespace-nowrap font-mono text-xs text-fg-secondary">{certKindLabel(c.kind, t("cert.kind.unknown"))}</span> },
    { key: "domains", header: t("cert.col.domains"), priority: "secondary", cell: (c) => <span className="font-mono text-xs text-fg-secondary">{c.domains.slice(0, 3).join(", ") + (c.domains.length > 3 ? " +" + (c.domains.length - 3) : "")}</span> },
    { key: "source", header: t("cert.col.source"), priority: "omit", className: "whitespace-nowrap", cell: (c) => <span className="whitespace-nowrap text-fg-secondary">{t(c.source === "acme" ? "cert.source.acme" : "cert.source.import")}</span> },
    { key: "issuer", header: t("cert.col.issuer"), priority: "omit", cell: (c) => <span className="text-fg-secondary">{c.issuer}</span> },
    {
      key: "not_after",
      header: t("cert.col.notAfter"),
      priority: "meta",
      className: "whitespace-nowrap",
      cell: (c) => {
        const tier = expiryTier(c.notAfter, now);
        const days = daysUntil(c.notAfter, now);
        const pct = Math.max(0, Math.min(100, (days / 90) * 100));
        const meterTone: HairlineMeterTone =
          tier === "expired" || tier === "d7" ? "danger" : tier === "d14" || tier === "d30" ? "warning" : "success";
        return (
          <div className="flex min-w-36 flex-col gap-1">
            <span className="flex items-center justify-between gap-2">
              <span className="hidden flex-col narrow:flex">
                <span className="font-mono text-xs text-fg-secondary">{format.dateTime(c.notAfter)}</span>
                <span className="text-2xs text-fg-tertiary">{format.relative(c.notAfter, now)}</span>
              </span>
              <ExpiryBadge notAfter={c.notAfter} now={now} />
            </span>
            <HairlineMeter value={pct} tone={meterTone} size="xs" label={c.name} />
          </div>
        );
      },
    },
  ]);

  const title = t("module.certificates");
  const isSiteView = search.view !== "channel";

  return (
    <ListDetailContext.Provider value={{ reload: certs.reload, setSelected }}>
      <PageScaffold
        title={title}
        description={t("module.certificates.desc")}
        eyebrow={t("nav.host.sites")}
        regionLabel={title}
        tabs={
          <TabLinks
            variant="underline"
            label={t("nav.host.sites")}
            tabs={[
              { key: "sites", label: t("host.tab.sitesRoutes"), to: "/hosts/$hostId/sites", params: { hostId }, current: false },
              { key: "certificates", label: t("host.tab.certificates"), to: "/hosts/$hostId/sites/certificates", params: { hostId }, current: true },
            ]}
          />
        }
        actions={
          isSiteView ? (
            <>
              <Button size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={certs.reload}>
                {t("common.refresh")}
              </Button>
              <Button size="sm" variant="primary" icon={<Plus aria-hidden className="size-3.5" />} unavailableReason={acmeReason} onClick={() => setAcmeOpen(true)}>
                {t("cert.acme.open")}
              </Button>
            </>
          ) : null
        }
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <TabLinks
              label={t("cert.views")}
              tabs={[
                { key: "site", label: t("cert.view.site"), to: "/hosts/$hostId/sites/certificates", params: { hostId }, search: { ...search, view: undefined }, current: isSiteView },
                { key: "channel", label: t("cert.view.channel"), to: "/hosts/$hostId/sites/certificates", params: { hostId }, search: { view: "channel" }, current: !isSiteView },
              ]}
            />
            {isSiteView ? (
              <div className="min-w-0 flex-1 narrow:max-w-2xl">
                <FilterBar
                  label={t("common.filter.label")}
                  search={
                    <SearchInput
                      label={t("common.search")}
                      clearLabel={t("common.search.clear")}
                      value={search.q ?? ""}
                      onChange={(q) => setSearch({ q: q || undefined })}
                      placeholder={t("cert.filter.qPlaceholder")}
                    />
                  }
                >
                  <Select
                    variant="filter"
                    label={t("cert.col.source")}
                    value={search.kind ?? ALL}
                    onValueChange={(v) => setSearch({ kind: v === ALL ? undefined : (v as CertSearch["kind"]) })}
                    options={[
                      { value: ALL, label: t("audit.filter.all") },
                      { value: "acme", label: t("cert.source.acme") },
                      { value: "import", label: t("cert.source.import") },
                    ]}
                  />
                  <Select
                    variant="filter"
                    label={t("cert.filter.expiring")}
                    value={search.expiring ? String(search.expiring) : ALL}
                    onValueChange={(v) => setSearch({ expiring: v === ALL ? undefined : (Number(v) as CertSearch["expiring"]) })}
                    options={[{ value: ALL, label: t("audit.filter.all") }, ...EXPIRING.map((d) => ({ value: String(d), label: t("cert.filter.within", { n: d }) }))]}
                  />
                </FilterBar>
              </div>
            ) : null}
          </div>
        }
      >
        {!isSiteView ? (
          <ChannelCertsView />
        ) : (
          <ResourceView resource={certs} skeleton={<TableSkeleton rows={6} columns={5} label={t("common.loading")} />}>
            {(all) => {
              const rows = filterCerts(all, search, now);
              const count = (pred: (c: SiteCert) => boolean) => all.filter(pred).length;
              const d30Count = count((c) => expiryTier(c.notAfter, now) !== "ok");
              const d7Count = count((c) => ["d7", "expired"].includes(expiryTier(c.notAfter, now)));
              const expiredCount = count((c) => expiryTier(c.notAfter, now) === "expired");
              const healthyCount = Math.max(0, all.length - d30Count);
              return (
                <div className="flex flex-col gap-3.5">
                  <m.section
                    aria-label={t("module.certificates")}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={SPRING_SNAPPY}
                    className="grid grid-cols-2 gap-2.5 narrow:grid-cols-4"
                  >
                    <KpiTile
                      label={t("cert.stat.total")}
                      value={all.length}
                      icon="certificates"
                      iconTinted
                      meter={all.length > 0 ? { value: (healthyCount / all.length) * 100, tone: "success" } : undefined}
                    />
                    <KpiTile
                      label={t("cert.stat.d30")}
                      value={d30Count}
                      tone={d30Count > 0 ? "info" : "default"}
                      icon="uptime"
                      iconTinted
                    />
                    <KpiTile
                      label={t("cert.stat.d7")}
                      value={d7Count}
                      tone={d7Count > 0 ? "warning" : "default"}
                      icon="security"
                      iconTinted
                      meter={d7Count > 0 && all.length > 0 ? { value: (d7Count / all.length) * 100, tone: "warning" } : undefined}
                    />
                    <KpiTile
                      label={t("cert.stat.expired")}
                      value={expiredCount}
                      tone={expiredCount > 0 ? "danger" : "default"}
                      icon="alerts"
                      iconTinted
                      meter={expiredCount > 0 && all.length > 0 ? { value: (expiredCount / all.length) * 100, tone: "danger" } : undefined}
                    />
                  </m.section>
                  {all.length ? <ExpiryTimeline certs={all} now={now} /> : null}
                  <DataTable
                    label={t("cert.table")}
                    columns={columns}
                    rows={rows}
                    rowKey={(c) => c.name}
                    selectedKey={selected}
                    onSelect={(c) => void navigate({ to: "/hosts/$hostId/sites/certificates/$name", params: { hostId, name: c.name }, search: { ...search } })}
                    empty={all.length === 0 ? t("cert.empty") : t("audit.emptyFiltered")}
                  />
                </div>
              );
            }}
          </ResourceView>
        )}
      </PageScaffold>
      <AcmeDialog
        open={acmeOpen}
        onOpenChange={setAcmeOpen}
        onDone={(name) => {
          setAcmeOpen(false);
          certs.reload();
          void navigate({ to: "/hosts/$hostId/sites/certificates/$name", params: { hostId, name }, search: { ...search } });
        }}
      />
      {detail}
    </ListDetailContext.Provider>
  );
}
