import { useState, type ReactNode } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";

import { PageScaffold } from "../../layout/PageScaffold";
import { Button } from "../../components/base/Button";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { ListDetailContext } from "../../components/composite/list-detail";
import { TabLinks } from "../../components/composite/TabLinks";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { describeCause, useAvailability } from "../../access";
import { useNavigation } from "../../routing";
import { AcmeDialog } from "./AcmeDialog";
import { useCertSource } from "./cert-source-context";
import { ExpiryTimeline } from "./ExpiryTimeline";
import { ExpiryBadge } from "./labels";
import { ChannelCertsView } from "./ChannelCertsView";
import { EXPIRING, certKindLabel, expiryTier, filterCerts, type CertSearch } from "./model";
import type { SiteCert } from "./source";
import { pickColumns } from "../../components/composite/columns";
import { useSettingValue } from "../../settings";
import { CERT_COLUMNS } from "./settings";

const ALL = "all";

/**
 * /certificates：站点证书（cert.list，所有登录账号可读）。到期时间线、三档到期统计、表格；详情是子路由，进详情面板。
 * ?view=channel 是内部通道 CA 与控制服务内部通道证书（ChannelCertsView）；远程命令行 证书放在身份和角色的令牌页。
 */
export function CertificatesPage({ search, detail }: { search: CertSearch; detail: ReactNode }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const source = useCertSource();
  const now = useNow();
  const { navigate } = useNavigation();
  const certs = useResource((signal) => source.list(signal), [source]);
  const [acmeOpen, setAcmeOpen] = useState(false);
  const acme = useAvailability("cert.acme");
  const acmeReason = acme.state === "unavailable" ? describeCause(acme.cause, i18n) : undefined;
  const setSearch = (patch: Partial<CertSearch>) => void navigate({ to: "/certificates", search: { ...search, ...patch }, replace: true });
  const [selected, setSelected] = useState<string | null>(null);

  const columnIds = useSettingValue<readonly string[]>("cert.columns", CERT_COLUMNS);
  const columns: Column<SiteCert>[] = pickColumns(columnIds, [
    { key: "name", header: t("cert.col.name"), cell: (c) => <span className="font-mono text-sm font-medium text-fg">{c.name}</span> },
    { key: "kind", header: t("cert.col.kind"), cell: (c) => <span className="font-mono text-xs text-fg-secondary">{certKindLabel(c.kind, t("cert.kind.unknown"))}</span> },
    { key: "domains", header: t("cert.col.domains"), cell: (c) => <span className="font-mono text-xs text-fg-secondary">{c.domains.slice(0, 3).join(", ") + (c.domains.length > 3 ? " +" + (c.domains.length - 3) : "")}</span> },
    { key: "source", header: t("cert.col.source"), cell: (c) => <span className="text-fg-secondary">{t(c.source === "acme" ? "cert.source.acme" : "cert.source.import")}</span> },
    { key: "issuer", header: t("cert.col.issuer"), cell: (c) => <span className="text-fg-secondary">{c.issuer}</span> },
    {
      key: "not_after",
      header: t("cert.col.notAfter"),
      cell: (c) => (
        <span className="flex items-center gap-3">
          <span className="flex flex-col">
            <span className="font-mono text-xs text-fg-secondary">{format.dateTime(c.notAfter)}</span>
            <span className="text-xs text-fg-tertiary">{format.relative(c.notAfter, now)}</span>
          </span>
          <ExpiryBadge notAfter={c.notAfter} now={now} />
        </span>
      ),
    },
  ]);

  const title = t("module.certificates");
  return (
    <ListDetailContext.Provider value={{ reload: certs.reload, setSelected }}>
      <PageScaffold
        title={title}
        description={t("module.certificates.desc")}
        eyebrow={t("nav.group.edge")}
        regionLabel={title}
        actions={
          search.view === "channel" ? null : (
            <>
              <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={certs.reload}>
                {t("common.refresh")}
              </Button>
              <Button variant="primary" icon={<Plus aria-hidden className="size-3.5" />} unavailableReason={acmeReason} onClick={() => setAcmeOpen(true)}>
                {t("cert.acme.open")}
              </Button>
            </>
          )
        }
      >
        <div className="mb-4">
          <TabLinks
            label={t("cert.views")}
            tabs={[
              { key: "site", label: t("cert.view.site"), to: "/certificates", search: { ...search, view: undefined }, current: search.view !== "channel" },
              { key: "channel", label: t("cert.view.channel"), to: "/certificates", search: { view: "channel" }, current: search.view === "channel" },
            ]}
          />
        </div>
        {search.view === "channel" ? (
          <ChannelCertsView />
        ) : (
          <ResourceView resource={certs}>
            {(all) => {
              const rows = filterCerts(all, search, now);
              const count = (pred: (c: SiteCert) => boolean) => all.filter(pred).length;
              const stats = [
                { key: "total", label: t("cert.stat.total"), value: all.length, tone: "text-fg" },
                { key: "d30", label: t("cert.stat.d30"), value: count((c) => expiryTier(c.notAfter, now) !== "ok"), tone: "text-state-info" },
                { key: "d7", label: t("cert.stat.d7"), value: count((c) => ["d7", "expired"].includes(expiryTier(c.notAfter, now))), tone: "text-state-danger" },
                { key: "expired", label: t("cert.stat.expired"), value: count((c) => expiryTier(c.notAfter, now) === "expired"), tone: "text-state-danger" },
              ];
              return (
                <div className="flex flex-col gap-4">
                  <div className="grid grid-cols-2 gap-3 compact:grid-cols-4">
                    {stats.map((s) => (
                      <div key={s.key} className="rounded-lg border border-line-subtle bg-surface px-4 py-3">
                        <p className="text-xs text-fg-tertiary">{s.label}</p>
                        <p className={"type-metric mt-1 " + s.tone}>{s.value}</p>
                      </div>
                    ))}
                  </div>
                  {all.length ? <ExpiryTimeline certs={all} now={now} /> : null}
                  <div className="grid grid-cols-2 gap-3 compact:grid-cols-4">
                    <div className="col-span-2">
                      <TextField label={t("common.search")} value={search.q ?? ""} onChange={(e) => setSearch({ q: e.target.value || undefined })} placeholder={t("cert.filter.qPlaceholder")} />
                    </div>
                    <Select label={t("cert.col.source")} value={search.kind ?? ALL} onValueChange={(v) => setSearch({ kind: v === ALL ? undefined : (v as CertSearch["kind"]) })} options={[{ value: ALL, label: t("audit.filter.all") }, { value: "acme", label: t("cert.source.acme") }, { value: "import", label: t("cert.source.import") }]} />
                    <Select label={t("cert.filter.expiring")} value={search.expiring ? String(search.expiring) : ALL} onValueChange={(v) => setSearch({ expiring: v === ALL ? undefined : (Number(v) as CertSearch["expiring"]) })} options={[{ value: ALL, label: t("audit.filter.all") }, ...EXPIRING.map((d) => ({ value: String(d), label: t("cert.filter.within", { n: d }) }))]} />
                  </div>
                  <DataTable
                    label={t("cert.table")}
                    columns={columns}
                    rows={rows}
                    rowKey={(c) => c.name}
                    selectedKey={selected}
                    onSelect={(c) => void navigate({ to: "/certificates/$name", params: { name: c.name }, search: { ...search } })}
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
          void navigate({ to: "/certificates/$name", params: { name }, search: { ...search } });
        }}
      />
      {detail}
    </ListDetailContext.Provider>
  );
}
