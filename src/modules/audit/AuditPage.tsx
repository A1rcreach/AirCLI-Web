import { useCallback, useMemo, useState, type ReactNode } from "react";
import { RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { formatDateTime } from "../../i18n/format";
import { PageScaffold } from "../../layout/PageScaffold";
import { Button } from "../../components/base/Button";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { Skeleton } from "../../components/base/Skeleton";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { HashText } from "../../components/composite/HashText";
import { ResourceView } from "../../components/composite/ResourceView";
import { TabLinks } from "../../components/composite/TabLinks";
import { useResource, type LiveResource } from "../../primitive/async";
import { useNavigation } from "../../routing";
import { ListDetailContext } from "../../components/composite/list-detail";
import { AuditDataContext } from "./audit-data";
import { useAuditSource } from "./audit-source-context";
import { EntryLabel, ResultBadge } from "./labels";
import { filterExec, filterRequests, pairRequests, parseAuditKey, requestResult, type AuditRequest, type Entry, type RequestResult } from "./model";
import { AUDIT_LIMITS, hasFilter, type AuditSearch } from "./search";
import type { ChainCheck, ExecRecord } from "./source";

const ENTRIES: readonly Entry[] = ["web", "plugin", "cli", "cli-remote", "oidc", "system", "other"];
const RESULTS: readonly RequestResult[] = ["ok", "denied", "failed", "dry-run", "pending"];
const ALL = "all";

/**
 * /audit：两层审计（授权 / 执行）的日志表、过滤、哈希链校验；条目详情是子路由（detail），渲染进详情面板。
 * 后端只给“最近 N 条”，所以窗口大小也在地址里（?limit），过滤全部在本页做。
 */
export function AuditPage({ search, detail }: { search: AuditSearch; detail: ReactNode }) {
  const { t, locale } = useI18n();
  const source = useAuditSource();
  const { navigate } = useNavigation();
  const layer = search.layer ?? "authz";
  const limit = search.limit ?? 500;
  const authz = useResource((signal) => source.authz(limit, signal), [source, limit]);
  const execRes = useResource((signal) => (layer === "exec" ? source.exec(limit, signal) : Promise.resolve([] as readonly ExecRecord[])), [source, limit, layer]);
  const chain = useResource((signal) => source.verify(layer, signal), [source, layer]);
  const exec = layer === "exec" ? execRes : null;
  // 详情子路由挂载时登记选中项，表格据此高亮
  const [selectedKey, setSelected] = useState<string | null>(null);
  const selected = parseAuditKey(selectedKey);

  const setSearch = useCallback((patch: Partial<AuditSearch>) => void navigate({ to: "/audit", search: { ...search, ...patch }, replace: true }), [navigate, search]);
  const openDetail = (l: "authz" | "exec", seq: number) => void navigate({ to: "/audit/$layer/$seq", params: { layer: l, seq: String(seq) }, search: { ...search } });

  const requests = useMemo(() => (authz.status === "ready" ? pairRequests(authz.data) : []), [authz]);
  const users = useMemo(() => {
    const names = new Set<string>();
    if (authz.status === "ready") authz.data.forEach((r) => names.add(r.user));
    if (exec?.status === "ready") exec.data.forEach((r) => names.add(r.user));
    return [...names].filter(Boolean).sort();
  }, [authz, exec]);

  const refresh = () => {
    authz.reload();
    execRes.reload();
    chain.reload();
  };

  const title = t("module.audit");
  const time = (ts: number) => <span className="whitespace-nowrap font-mono text-xs text-fg-secondary">{formatDateTime(locale, ts, { seconds: true })}</span>;
  const authzColumns: Column<AuditRequest>[] = [
    { key: "time", header: t("audit.col.time"), cell: (r) => time(r.head.ts), className: "w-44" },
    { key: "user", header: t("audit.col.user"), cell: (r) => <span className="font-medium text-fg">{r.head.user || "—"}</span> },
    { key: "entry", header: t("audit.col.entry"), cell: (r) => <EntryLabel via={r.head.via} /> },
    { key: "op", header: t("audit.col.op"), cell: (r) => <span className="font-mono text-xs text-fg">{r.head.op}</span> },
    { key: "result", header: t("audit.col.result"), cell: (r) => <ResultBadge result={requestResult(r)} /> },
    { key: "request", header: t("audit.col.request"), cell: (r) => <HashText value={r.head.requestId} size={10} />, className: "w-32" },
  ];
  const execColumns: Column<ExecRecord>[] = [
    { key: "seq", header: t("audit.col.seq"), cell: (r) => <span className="font-mono text-xs text-fg-tertiary">#{r.seq}</span>, className: "w-16" },
    { key: "time", header: t("audit.col.time"), cell: (r) => time(r.ts), className: "w-44" },
    { key: "user", header: t("audit.col.user"), cell: (r) => <span className="font-medium text-fg">{r.user || "—"}</span> },
    { key: "op", header: t("audit.col.op"), cell: (r) => <span className="font-mono text-xs text-fg">{r.op}</span> },
    { key: "result", header: t("audit.col.result"), cell: (r) => <ResultBadge result={r.decision === "deny" ? "denied" : r.outcome === "ok" ? "ok" : r.outcome ? "failed" : "pending"} /> },
    { key: "process", header: t("audit.col.process"), cell: (r) => <span className="font-mono text-xs text-fg-tertiary">{"uid " + r.uid + " · pid " + r.pid}</span> },
    { key: "opId", header: t("audit.col.opId"), cell: (r) => <HashText value={r.opId} size={10} />, className: "w-32" },
  ];

  return (
    <ListDetailContext.Provider value={{ reload: refresh, setSelected }}>
      <AuditDataContext.Provider value={{ limit, authz, exec }}>
        <PageScaffold
          title={title}
          description={t("module.audit.desc")}
          eyebrow={t("nav.group.security")}
          regionLabel={title}
          actions={
            <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={refresh}>
              {t("common.refresh")}
            </Button>
          }
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <TabLinks
              label={t("module.audit")}
              tabs={[
                { key: "authz", label: t("audit.layer.authz"), to: "/audit", search: { ...search, layer: undefined }, current: layer === "authz" },
                { key: "exec", label: t("audit.layer.exec"), to: "/audit", search: { ...search, layer: "exec", entry: undefined }, current: layer === "exec" },
              ]}
            />
            <ChainStatus chain={chain} onVerify={chain.reload} />
          </div>
          <p className="mb-4 text-sm text-fg-tertiary">{t(layer === "exec" ? "audit.layer.exec.desc" : "audit.layer.authz.desc")}</p>

          <div className="mb-3 grid grid-cols-2 gap-3 compact:grid-cols-4 inspector:grid-cols-5 [&>*]:min-w-0">
            <Select label={t("audit.filter.user")} value={search.user ?? ALL} onValueChange={(v) => setSearch({ user: v === ALL ? undefined : v })} options={[{ value: ALL, label: t("audit.filter.all") }, ...users.map((u) => ({ value: u, label: u }))]} />
            {layer === "authz" ? (
              <Select label={t("audit.filter.entry")} value={search.entry ?? ALL} onValueChange={(v) => setSearch({ entry: v === ALL ? undefined : (v as Entry) })} options={[{ value: ALL, label: t("audit.filter.all") }, ...ENTRIES.map((e) => ({ value: e, label: t(("audit.entry." + e) as "audit.entry.web") }))]} />
            ) : null}
            <Select label={t("audit.filter.result")} value={search.result ?? ALL} onValueChange={(v) => setSearch({ result: v === ALL ? undefined : (v as RequestResult) })} options={[{ value: ALL, label: t("audit.filter.all") }, ...RESULTS.filter((r) => layer === "authz" || r === "ok" || r === "denied" || r === "failed").map((r) => ({ value: r, label: t(("audit.result." + r) as "audit.result.ok") }))]} />
            <TextField label={t("audit.filter.op")} mono value={search.op ?? ""} onChange={(e) => setSearch({ op: e.target.value || undefined })} placeholder="service." />
            <Select label={t("audit.filter.limit")} value={String(limit)} onValueChange={(v) => setSearch({ limit: Number(v) as AuditSearch["limit"] })} options={AUDIT_LIMITS.map((n) => ({ value: String(n), label: t("audit.filter.limitValue", { n }) }))} />
            <div className="col-span-2 inspector:col-span-3">
              <TextField label={t("audit.filter.q")} value={search.q ?? ""} onChange={(e) => setSearch({ q: e.target.value || undefined })} placeholder={t("audit.filter.qPlaceholder")} />
            </div>
            <TextField label={t("audit.filter.from")} type="date" value={search.from ?? ""} onChange={(e) => setSearch({ from: e.target.value || undefined })} />
            <TextField label={t("audit.filter.to")} type="date" value={search.to ?? ""} onChange={(e) => setSearch({ to: e.target.value || undefined })} />
          </div>
          <div className="mb-3 flex min-h-7 flex-wrap items-center gap-3">
            {search.request ? <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-mono text-xs text-accent-fg">{t("audit.filter.request", { id: search.request })}</span> : null}
            {hasFilter(search) ? (
              <Button variant="ghost" size="sm" onClick={() => void navigate({ to: "/audit", search: { layer: search.layer, limit: search.limit }, replace: true })}>
                {t("audit.filter.clear")}
              </Button>
            ) : null}
          </div>

          {layer === "authz" ? (
            <ResourceView resource={authz}>
              {(records) => {
                const rows = filterRequests(requests, search);
                return (
                  <>
                    <p className="mb-2 font-mono text-xs text-fg-tertiary">{t("audit.summary", { shown: rows.length, total: requests.length, limit })}</p>
                    <DataTable
                      label={t("audit.layer.authz")}
                      columns={authzColumns}
                      rows={rows}
                      rowKey={(r) => r.key}
                      selectedKey={selected && selected.layer === "authz" ? requests.find((r) => r.intent?.seq === selected.seq || r.result?.seq === selected.seq)?.key : null}
                      onSelect={(r) => openDetail("authz", r.head.seq)}
                      rowTone={(r) => (requestResult(r) === "denied" ? "danger" : undefined)}
                      empty={records.length === 0 ? t("audit.empty") : t("audit.emptyFiltered")}
                    />
                  </>
                );
              }}
            </ResourceView>
          ) : (
            <ResourceView resource={execRes}>
              {(records) => {
                const rows = filterExec(records, search);
                return (
                  <>
                    <p className="mb-2 font-mono text-xs text-fg-tertiary">{t("audit.summary", { shown: rows.length, total: records.length, limit })}</p>
                    <DataTable
                      label={t("audit.layer.exec")}
                      columns={execColumns}
                      rows={rows}
                      rowKey={(r) => String(r.seq)}
                      selectedKey={selected && selected.layer === "exec" ? String(selected.seq) : null}
                      onSelect={(r) => openDetail("exec", r.seq)}
                      rowTone={(r) => (r.decision === "deny" ? "danger" : undefined)}
                      empty={records.length === 0 ? t("audit.empty") : t("audit.emptyFiltered")}
                    />
                  </>
                );
              }}
            </ResourceView>
          )}
        </PageScaffold>
        {detail}
      </AuditDataContext.Provider>
    </ListDetailContext.Provider>
  );
}

function ChainStatus({ chain, onVerify }: { chain: LiveResource<ChainCheck>; onVerify: () => void }) {
  const { t } = useI18n();
  if (chain.status === "loading") return <Skeleton className="h-8 w-72" label={t("audit.chain.verifying")} />;
  if (chain.status === "error")
    return (
      <Button size="sm" variant="ghost" onClick={onVerify}>
        {t("audit.chain.verify")}
      </Button>
    );
  const c = chain.data;
  return (
    <div role="status" className={"flex items-center gap-3 rounded-md border px-3 py-1.5 text-sm " + (c.ok ? "border-state-success/30 bg-state-success-soft/40" : "border-state-danger/40 bg-state-danger-soft/50")}>
      {c.ok ? <ShieldCheck aria-hidden className="size-4 text-state-success" /> : <ShieldAlert aria-hidden className="size-4 text-state-danger" />}
      <span className={c.ok ? "text-fg" : "font-medium text-state-danger"}>{c.ok ? t("audit.chain.ok") : t("audit.chain.broken", { seq: c.badSeq })}</span>
      <span className="font-mono text-xs text-fg-tertiary">{t("audit.chain.records", { n: c.records })}</span>
      <span className="font-mono text-xs text-fg-tertiary">
        {t("audit.chain.head")} <HashText value={c.head} size={10} />
      </span>
      <button type="button" onClick={onVerify} disabled={chain.refreshing} className="rounded-sm px-1.5 py-0.5 text-xs text-accent-fg hover:bg-hover disabled:opacity-50">
        {t("audit.chain.verify")}
      </button>
    </div>
  );
}
