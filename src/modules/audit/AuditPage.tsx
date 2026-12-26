import { FilterBar } from "../../components/composite/FilterBar";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";

import * as m from "motion/react-m";
import { PageScaffold } from "../../layout/PageScaffold";
import { KpiTile, MetricIcon } from "../../components/visual";
import { SPRING_SNAPPY } from "../../runtime/motion";
import { Button } from "../../components/base/Button";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { Skeleton, TableSkeleton } from "../../components/base/Skeleton";
import { CommitTextField } from "../../components/composite/CommitTextField";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { EntryLabel } from "../../domain-ui/composite/EntryLabel";
import { HashText } from "../../components/composite/HashText";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import { TabLinks } from "../../domain-ui/composite/TabLinks";
import { Time } from "../../domain-ui/composite/Time";
import { pickColumns } from "../../components/composite/columns";
import { QueueKeyHintBar } from "../../domain-ui/composite/QueueDetail";
import { useQueueNavigation } from "../../components/composite/use-queue-navigation";
import { useDomainQuery, usePagedDomainQuery, type DomainQueryResult, type PagedDomainResult, queryKeys } from "../../api";
import { useSources } from "../../ports";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { useNavigation } from "../../navigation";
import { useSettingValue } from "../../settings";
import { ListDetailContext } from "../../components/composite/list-detail";
import { AuditDataContext, useAuthzData, useExecData } from "./audit-data";
import { AccountLabel, ResultBadge } from "./labels";
import { execResult, pairRequests, parseAuditKey, requestResult, type AuditRequest } from "./model";
import { auditQuery } from "./query";
import { AUDIT_ENTRIES, AUDIT_LIMITS, AUDIT_RANGES, AUDIT_RESULTS, hasFilter, type AuditSearch } from "./search";
import type { AuditQuery, ChainCheck, DecisionRecord, ExecRecord } from "./source";
import { includesLiteral } from "../../primitive/includes-literal";
import { tKey } from "../../i18n/locale";

const ALL = "all";
const DEFAULT_RANGES = ["1h", "24h", "7d", "30d"] as const;
const DEFAULT_COLUMNS: readonly string[] = ["time", "account", "entry", "op", "target", "result", "request_id"];

/**
 * /audit：两层审计（授权 / 执行）的日志表、过滤、哈希链校验；条目详情是子路由（detail），渲染进详情面板。
 * 过滤和翻页都在服务端（audit.authz.list / audit.exec.list）：条件在地址里，换条件从第一页重读，“加载更多”按游标读下一页。
 */
export function AuditPage({ search, detail }: { search: AuditSearch; detail: ReactNode }) {
  const { t } = useI18n();
  const source = useSources().audit;
  const { navigate } = useNavigation();
  const layer = search.layer ?? "authz";
  const rangeSetting = String(useSettingValue("audit.default_range", "24h"));
  const defaultRange = DEFAULT_RANGES.find((r) => r === rangeSetting) ?? "24h";
  const zone = String(useSettingValue("ui.time_zone", "local")) === "UTC" ? "UTC" : "local";
  // 起算时刻在开始读第一页时定下来、翻页期间不动（游标只对同一组条件有效）；刷新时重定
  const [anchor, setAnchor] = useState(() => Math.floor(Date.now() / 1000));
  const [tick, setTick] = useState(0);
  const query = useMemo(
    () => auditQuery(search, { now: anchor, defaultRange, zone }),
    [search, anchor, defaultRange, zone],
  );
  const queryKey = JSON.stringify(query);
  const chain = useDomainQuery(queryKeys.hub.audit.verify(layer), (signal) => source.verify(layer, signal));
  // 详情子路由挂载时登记选中项，表格据此高亮
  const [selectedKey, setSelected] = useState<string | null>(null);

  const setSearch = useCallback((patch: Partial<AuditSearch>) => void navigate({ to: "/governance/audit", search: { ...search, ...patch }, replace: true }), [navigate, search]);
  const refresh = () => {
    setAnchor(Math.floor(Date.now() / 1000));
    setTick((n) => n + 1);
    chain.reload();
  };

  const title = t("module.audit");
  /** 收在“更多筛选”里的条件有几项在生效：有就默认展开，让用户看得见 */
  const advancedCount = [search.account, search.op, search.target, search.request, search.from, search.to].filter(Boolean).length;
  const body = { search, selected: parseAuditKey(selectedKey) };
  const Data = layer === "authz" ? AuthzData : ExecData;
  return (
    <ListDetailContext.Provider value={{ reload: refresh, setSelected }}>
      <Data query={query} queryKey={queryKey} tick={tick}>
      <PageScaffold
        title={title}
        description={t("module.audit.desc")}
        regionLabel={title}
        meta={<ChainStatus chain={chain} onVerify={chain.reload} />}
        actions={
          <Button size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={refresh}>
            {t("common.refresh")}
          </Button>
        }
        toolbar={
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <TabLinks
                label={t("module.audit")}
                tabs={[
                  { key: "authz", label: t("audit.layer.authz"), to: "/governance/audit", search: { ...search, layer: undefined }, current: layer === "authz" },
                  { key: "exec", label: t("audit.layer.exec"), to: "/governance/audit", search: { ...search, layer: "exec", result: search.result === "dry-run" ? undefined : search.result }, current: layer === "exec" },
                ]}
              />
              <span className="hidden text-xs text-fg-tertiary compact:inline">{t(layer === "exec" ? "audit.layer.exec.desc" : "audit.layer.authz.desc")}</span>
            </div>
            <FilterBar
              label={t("common.filter.label")}
              more={{
                label: t("common.filter.more"),
                hint: advancedCount ? t("common.filter.active", { n: advancedCount }) : t("audit.filter.moreHint"),
                open: advancedCount > 0,
                content: (
                  <>
                    <CommitTextField label={t("audit.filter.account")} value={search.account ?? ""} onCommit={(v) => setSearch({ account: v || undefined })} placeholder="zhu" />
                    <CommitTextField label={t("audit.filter.op")} mono value={search.op ?? ""} onCommit={(v) => setSearch({ op: v || undefined })} placeholder="service." description={t("audit.filter.opHint")} />
                    <CommitTextField label={t("audit.filter.target")} mono value={search.target ?? ""} onCommit={(v) => setSearch({ target: v || undefined })} placeholder="service:web" description={t("audit.filter.targetHint")} />
                    <CommitTextField label={t("audit.filter.request")} mono value={search.request ?? ""} onCommit={(v) => setSearch({ request: v || undefined })} />
                    <TextField label={t("audit.filter.from")} type="date" value={search.from ?? ""} onChange={(e) => setSearch({ from: e.target.value || undefined })} />
                    <TextField label={t("audit.filter.to")} type="date" value={search.to ?? ""} onChange={(e) => setSearch({ to: e.target.value || undefined })} />
                  </>
                ),
              }}
            >
              <Select
                variant="filter"
                label={t("audit.filter.result")}
                value={search.result ?? ALL}
                onValueChange={(v) => setSearch({ result: v === ALL ? undefined : v })}
                options={[{ value: ALL, label: t("audit.filter.all") }, ...AUDIT_RESULTS.filter((r) => layer === "authz" || r !== "dry-run").map((r) => ({ value: r, label: tKey(t, "audit.result.", r) }))]}
              />
              <Select
                variant="filter"
                label={t("audit.filter.range")}
                value={search.range ?? defaultRange}
                disabled={Boolean(search.from || search.to)}
                onValueChange={(v) => setSearch({ range: v })}
                options={AUDIT_RANGES.map((r) => ({ value: r, label: tKey(t, "audit.range.", r) }))}
              />
              <Select
                variant="filter"
                label={t("audit.filter.entry")}
                value={search.entry ?? ALL}
                onValueChange={(v) => setSearch({ entry: v === ALL ? undefined : v })}
                options={[
                  { value: ALL, label: t("audit.filter.all") },
                  ...[...AUDIT_ENTRIES, ...(search.entry && !includesLiteral(AUDIT_ENTRIES, search.entry) ? [search.entry] : [])].map((e) => ({ value: e, label: <EntryLabel via={e} /> })),
                ]}
              />
              <Select
                variant="filter"
                label={t("audit.filter.limit")}
                value={String(search.limit ?? 100)}
                onValueChange={(v) => setSearch({ limit: AUDIT_LIMITS.find((n) => String(n) === v) })}
                options={AUDIT_LIMITS.map((n) => ({ value: String(n), label: t("audit.filter.limitValue", { n }) }))}
              />
              {hasFilter(search) ? (
                <Button variant="ghost" size="sm" onClick={() => void navigate({ to: "/governance/audit", search: { layer: search.layer, limit: search.limit }, replace: true })}>
                  {t("audit.filter.clear")}
                </Button>
              ) : null}
            </FilterBar>
          </div>
        }
      >
        {layer === "authz" ? <AuthzBody {...body} /> : <ExecBody {...body} />}
      </PageScaffold>
      {detail}
      </Data>
    </ListDetailContext.Provider>
  );
}

interface DataProps {
  query: AuditQuery;
  queryKey: string;
  tick: number;
  children: ReactNode;
}

interface BodyProps {
  search: AuditSearch;
  selected: { layer: "authz" | "exec"; seq: number } | null;
}

/** 当前层的记录在页面层读：表格和详情面板（子路由）共用这一份 */
function AuthzData({ query, queryKey, tick, children }: DataProps) {
  const source = useSources().audit;
  const records = usePagedDomainQuery<DecisionRecord>(queryKeys.hub.audit.authz(queryKey, tick), (cursor, signal) => source.authz(query, cursor, signal));
  return <AuditDataContext.Provider value={{ layer: "authz", authz: records, exec: null }}>{children}</AuditDataContext.Provider>;
}

function ExecData({ query, queryKey, tick, children }: DataProps) {
  const source = useSources().audit;
  const records = usePagedDomainQuery<ExecRecord>(queryKeys.hub.audit.exec(queryKey, tick), (cursor, signal) => source.exec(query, cursor, signal));
  return <AuditDataContext.Provider value={{ layer: "exec", authz: null, exec: records }}>{children}</AuditDataContext.Provider>;
}

function AuthzBody({ search, selected }: BodyProps) {
  const { t } = useI18n();
  const { navigate } = useNavigation();
  const now = useNow();
  const columnIds = useSettingValue<readonly string[]>("audit.columns", DEFAULT_COLUMNS);
  const records = useAuthzData();
  const requests = useMemo(() => (records.data ? pairRequests(records.data) : []), [records.data]);
  const selectedKey =
    selected && selected.layer === "authz"
      ? (requests.find((r) => r.intent?.seq === selected.seq || r.result?.seq === selected.seq)?.key ?? null)
      : null;
  const openAuthz = useCallback(
    (r: AuditRequest) =>
      void navigate({
        to: "/governance/audit/$layer/$seq",
        params: { layer: "authz", seq: String(r.head.seq) },
        search: { ...search },
      }),
    [navigate, search],
  );
  const closeDetail = useCallback(
    () => void navigate({ to: "/governance/audit", search: { ...search } }),
    [navigate, search],
  );
  const nav = useQueueNavigation({
    id: "audit.authz",
    items: requests,
    getKey: (r) => r.key,
    activeKey: selectedKey,
    onActivate: openAuthz,
    onDeactivate: closeDetail,
    actionKey: { key: "c", run: (r) => void navigator.clipboard?.writeText(r.head.requestId) },
  });
  const all: Column<AuditRequest>[] = [
    { key: "time", header: t("audit.col.time"), priority: "secondary", cell: (r) => <Time ts={unixSeconds(r.head.ts)} now={now} seconds className="whitespace-nowrap font-mono text-xs text-fg-secondary" />, className: "w-44" },
    { key: "account", header: t("audit.col.account"), priority: "primary", cell: (r) => <span className="font-medium text-fg"><AccountLabel account={r.head.account} /></span> },
    { key: "entry", header: t("audit.col.entry"), priority: "omit", cell: (r) => <EntryLabel via={r.head.via} /> },
    { key: "op", header: t("audit.col.op"), priority: "secondary", cell: (r) => <span className="font-mono text-xs text-fg">{r.head.op}</span> },
    { key: "target", header: t("audit.col.target"), priority: "omit", cell: (r) => <TargetText value={r.head.target} /> },
    { key: "result", header: t("audit.col.result"), priority: "meta", cell: (r) => <ResultBadge result={requestResult(r)} /> },
    { key: "request_id", header: t("audit.col.request"), priority: "omit", cell: (r) => <HashText value={r.head.requestId} size={10} />, className: "w-32" },
  ];
  return (
    <>
      <ResourceView resource={records} skeleton={<TableSkeleton rows={8} columns={5} label={t("common.loading")} />}>
        {(rows) => (
          <>
            <m.section
              aria-label={t("audit.layer.authz")}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_SNAPPY}
              className="mb-3 grid grid-cols-2 gap-2.5 narrow:grid-cols-3"
            >
              <KpiTile label={t("audit.layer.authz")} value={requests.length} icon="audit" iconTinted />
              <KpiTile
                label={t("audit.result.denied")}
                value={requests.filter((r) => requestResult(r) === "denied").length}
                tone={requests.some((r) => requestResult(r) === "denied") ? "danger" : "success"}
                icon="alerts"
                iconTinted
              />
              <KpiTile
                label={t("audit.result.ok")}
                value={requests.filter((r) => requestResult(r) === "ok").length}
                tone="success"
                icon="security"
                iconTinted
              />
            </m.section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 font-mono text-xs tabular-nums text-fg-tertiary">
                <MetricIcon kind="audit" size="xs" />
                {t("audit.summary.authz", { n: rows.length, requests: requests.length })}
              </p>
              <QueueKeyHintBar />
            </div>
            <DataTable
              label={t("audit.layer.authz")}
              columns={pickColumns(columnIds, all)}
              rows={requests}
              rowKey={(r) => r.key}
              selectedKey={selectedKey}
              focusedKey={nav.focusedKey}
              onSelect={openAuthz}
              rowTone={(r) => (requestResult(r) === "denied" ? "danger" : undefined)}
              empty={hasFilter(search) ? t("audit.emptyFiltered") : t("audit.empty")}
            />
            <MoreFooter records={records} />
          </>
        )}
      </ResourceView>
    </>
  );
}

function ExecBody({ search, selected }: BodyProps) {
  const { t } = useI18n();
  const { navigate } = useNavigation();
  const now = useNow();
  const columnIds = useSettingValue<readonly string[]>("audit.columns", DEFAULT_COLUMNS);
  const records = useExecData();
  const execRows = useMemo(() => records.data ?? [], [records.data]);
  const selectedKey = selected && selected.layer === "exec" ? String(selected.seq) : null;
  const openExec = useCallback(
    (r: ExecRecord) =>
      void navigate({
        to: "/governance/audit/$layer/$seq",
        params: { layer: "exec", seq: String(r.seq) },
        search: { ...search },
      }),
    [navigate, search],
  );
  const closeDetail = useCallback(
    () => void navigate({ to: "/governance/audit", search: { ...search } }),
    [navigate, search],
  );
  const nav = useQueueNavigation({
    id: "audit.exec",
    items: execRows,
    getKey: (r) => String(r.seq),
    activeKey: selectedKey,
    onActivate: openExec,
    onDeactivate: closeDetail,
    actionKey: { key: "c", run: (r) => void navigator.clipboard?.writeText(r.requestId) },
  });
  const seq: Column<ExecRecord> = { key: "seq", header: t("audit.col.seq"), cell: (r) => <span className="font-mono text-xs text-fg-tertiary">#{r.seq}</span>, className: "w-16" };
  const all: Column<ExecRecord>[] = [
    { key: "time", header: t("audit.col.time"), priority: "secondary", cell: (r) => <Time ts={unixSeconds(r.ts)} now={now} seconds className="whitespace-nowrap font-mono text-xs text-fg-secondary" />, className: "w-44" },
    { key: "account", header: t("audit.col.account"), priority: "primary", cell: (r) => <span className="font-medium text-fg"><AccountLabel account={r.account} /></span> },
    { key: "entry", header: t("audit.col.entry"), priority: "omit", cell: (r) => <EntryLabel via={r.via} /> },
    { key: "op", header: t("audit.col.op"), priority: "secondary", cell: (r) => <span className="font-mono text-xs text-fg">{r.op}</span> },
    { key: "target", header: t("audit.col.target"), priority: "omit", cell: (r) => <TargetText value={r.target} /> },
    { key: "result", header: t("audit.col.result"), priority: "meta", cell: (r) => <ResultBadge result={execResult(r)} /> },
    { key: "request_id", header: t("audit.col.request"), priority: "omit", cell: (r) => <HashText value={r.requestId} size={10} />, className: "w-32" },
  ];
  return (
    <>
      <ResourceView resource={records} skeleton={<TableSkeleton rows={8} columns={5} label={t("common.loading")} />}>
        {(rows) => (
          <>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="font-mono text-xs tabular-nums text-fg-tertiary">{t("audit.summary.exec", { n: rows.length })}</p>
              <QueueKeyHintBar />
            </div>
            <DataTable
              label={t("audit.layer.exec")}
              columns={[seq, ...pickColumns(columnIds, all)]}
              rows={rows}
              rowKey={(r) => String(r.seq)}
              selectedKey={selectedKey}
              focusedKey={nav.focusedKey}
              onSelect={openExec}
              rowTone={(r) => (r.decision === "deny" ? "danger" : undefined)}
              empty={hasFilter(search) ? t("audit.emptyFiltered") : t("audit.empty")}
            />
            <MoreFooter records={records} />
          </>
        )}
      </ResourceView>
    </>
  );
}

/** 请求针对的对象：kind:name；无对象显示破折号 */
function TargetText({ value }: { value: string }) {
  return <span className="font-mono text-xs text-fg-secondary">{value || "—"}</span>;
}

/** 表格下面：还有下一页就给“加载更多”，读失败给提示（已读到的页保留，再点重试），到头了说一声 */
function MoreFooter<T>({ records }: { records: PagedDomainResult<T> }) {
  const { t } = useI18n();
  return (
    <div className="mt-3 flex items-center justify-center gap-3 text-xs text-fg-tertiary">
      {records.moreError !== undefined ? <span role="alert" className="text-state-danger">{t("audit.more.failed")}</span> : null}
      {records.hasMore ? (
        <Button size="sm" disabled={records.loadingMore} onClick={records.loadMore}>
          {records.loadingMore ? t("audit.more.loading") : t("audit.more")}
        </Button>
      ) : (
        <span>{t("audit.end")}</span>
      )}
    </div>
  );
}

function ChainStatus({ chain, onVerify }: { chain: DomainQueryResult<ChainCheck>; onVerify: () => void }) {
  const { t } = useI18n();
  if (chain.isPending) return <Skeleton className="h-8 w-72" label={t("audit.chain.verifying")} />;
  if (chain.isError || !chain.data)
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
      <button type="button" onClick={onVerify} disabled={chain.isFetching} className="rounded-sm px-1.5 py-0.5 text-xs text-accent-fg hover:bg-hover disabled:opacity-50">
        {t("audit.chain.verify")}
      </button>
    </div>
  );
}
