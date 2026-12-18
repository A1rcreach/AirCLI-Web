import { FilterBar } from "../../components/composite/FilterBar";
import { SearchInput } from "../../components/composite/SearchInput";
import { StatBand } from "../../components/composite/StatBand";
import { useState } from "react";
import { Eye, RefreshCw, ScanSearch, Stethoscope } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { PageScaffold } from "../../layout/PageScaffold";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { TabLinks } from "../../components/composite/TabLinks";
import { NodeScopeBanner } from "../../components/composite/NodeScopeBanner";
import { useNodeScope } from "../../node-scope";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { useNavigation } from "../../routing";
import { useMonitorSource } from "./monitor-source-context";
import { FINDING_KINDS, categoryCounts, filterFindings, type DiscoveryView, type MonitorSearch } from "./model";
import { managedScope, type CheckResult, type Finding, type MonitorItems, type ObserveResult } from "./source";
import { ItemsView } from "./ItemsView";
import { DockerDiscovery } from "./DockerDiscovery";
import { RootsView } from "./RootsView";
import { AlertsView } from "./AlertsView";
import { ScanPanel } from "./ScanPanel";
import { useFindingKindLabel } from "./labels";

const ALL = "all";
const CHECK_TONE: Record<string, BadgeTone> = { pass: "success", warning: "warning", fail: "danger" };
const DISCOVERY_PATH = "/discovery" as const;

/**
 * /services/discovery：服务域下的平台级发现与监控。五个视图：
 * 行为发现（service.monitor.findings）、目录归属（service.discovery.items：服务根下每个条目归谁、由哪条规则判定）、
 * Docker 自动发现（service.discovery.pending / ignore / run，模式即设置 discovery.docker.mode）、
 * 正在触发的指标告警（service.monitor.alerts）与服务根（service.discovery.config）。
 * 页头的“立即扫描”扫受管根（默认范围）；按范围扫描、路径观察、检查单个服务跟着发现与归属两个视图。
 */
export function MonitoringPage({ search }: { search: MonitorSearch }) {
  const { t } = useI18n();
  const source = useMonitorSource();
  const { nodeId } = useNodeScope();
  const { navigate } = useNavigation();
  const openOnly = search.state !== "all";
  const items = useResource((signal) => source.items(signal), [source, nodeId]);
  const findings = useResource((signal) => source.findings(openOnly, signal), [source, openOnly, nodeId]);
  const run = useRunAction();
  const setSearch = (patch: Partial<MonitorSearch>) => void navigate({ to: DISCOVERY_PATH, search: { ...search, ...patch }, replace: true });
  const refresh = () => {
    items.reload();
    findings.reload();
  };
  const scan = async () => {
    if (await run(() => source.scan(managedScope()), t("monitor.scanDone"))) refresh();
  };
  const title = t("module.discovery");
  const view: DiscoveryView = search.view ?? "findings";
  const tab = (key: DiscoveryView) => ({
    key,
    label: t(("monitor.view." + key) as MessageKey),
    to: DISCOVERY_PATH,
    search: key === "findings" ? { state: search.state, severity: search.severity, kind: search.kind, q: search.q } : key === "items" ? { view: key, category: search.category, root: search.root, q: search.q } : { view: key },
    current: view === key,
  });
  return (
    <PageScaffold
      title={title}
      description={t("module.discovery.desc")}
      eyebrow={t("nav.group.operate")}
      regionLabel={title}
      hero
      actions={
        <>
          <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={refresh}>
            {t("common.refresh")}
          </Button>
          <ActionButton op="service.monitor.scan" variant="primary" icon={<ScanSearch aria-hidden className="size-3.5" />} question={t("monitor.scanQuestion")} onRun={() => void scan()}>
            {t("monitor.scan")}
          </ActionButton>
        </>
      }
    >
      <div className="mb-4">
        <NodeScopeBanner />
      </div>
      <Summary items={items.status === "ready" ? items.data : null} findings={findings.status === "ready" ? findings.data : null} openOnly={openOnly} />
      <div className="mb-3 mt-6 flex flex-wrap items-center justify-between gap-3">
        <TabLinks label={title} tabs={[tab("findings"), tab("items"), tab("docker"), tab("alerts"), tab("roots")]} />
      </div>
      {view === "findings" ? (
        <>
          <div className="mb-3">
            <FilterBar label={t("common.filter.label")} search={<SearchInput label={t("common.search")} clearLabel={t("common.search.clear")} value={search.q ?? ""} onChange={(q) => setSearch({ q: q || undefined })} placeholder={t("monitor.filter.qPlaceholder")} />}>
              <Select variant="filter" label={t("monitor.filter.state")} value={search.state ?? "open"} onValueChange={(v) => setSearch({ state: v === "all" ? "all" : undefined })} options={[{ value: "open", label: t("monitor.state.open") }, { value: "all", label: t("monitor.state.all") }]} />
              <Select variant="filter" label={t("monitor.filter.severity")} value={search.severity ?? ALL} onValueChange={(v) => setSearch({ severity: v === ALL ? undefined : (v as MonitorSearch["severity"]) })} options={[{ value: ALL, label: t("audit.filter.all") }, { value: "warning", label: t("monitor.severity.warning") }, { value: "info", label: t("monitor.severity.info") }]} />
              <Select variant="filter" label={t("monitor.filter.kind")} value={search.kind ?? ALL} onValueChange={(v) => setSearch({ kind: v === ALL ? undefined : v })} options={[{ value: ALL, label: t("audit.filter.all") }, ...FINDING_KINDS.map((k) => ({ value: k, label: t(("monitor.kind." + k) as MessageKey) }))]} />
            </FilterBar>
          </div>
          <ResourceView resource={findings}>{(all) => <FindingsTable rows={filterFindings(all, search)} total={all.length} />}</ResourceView>
        </>
      ) : view === "items" ? (
        <ResourceView resource={items}>{(data) => <ItemsView data={data} search={search} setSearch={setSearch} />}</ResourceView>
      ) : view === "docker" ? (
        <DockerDiscovery />
      ) : view === "alerts" ? (
        <AlertsView />
      ) : (
        <RootsView onSaved={items.reload} />
      )}
      {view === "findings" || view === "items" ? (
        <>
          {items.status === "ready" ? <ScanPanel roots={items.data.roots} onDone={refresh} /> : null}
          <PathObserve />
          <ServiceCheck />
        </>
      ) : null}
    </PageScaffold>
  );
}

function Summary({ items, findings, openOnly }: { items: MonitorItems | null; findings: readonly Finding[] | null; openOnly: boolean }) {
  const { t, format } = useI18n();
  const now = useNow();
  const open = findings?.filter((f) => !f.resolvedAt) ?? [];
  const scan = items?.lastScan;
  const counts = items ? categoryCounts(items.items, undefined) : null;
  const tiles = [
    { key: "warning", label: t("monitor.stat.warning"), value: findings ? String(open.filter((f) => f.severity === "warning").length) : "—", tone: "text-state-warning" },
    { key: "info", label: t("monitor.stat.info"), value: findings ? String(open.filter((f) => f.severity !== "warning").length) : "—", tone: "text-state-info" },
    { key: "items", label: t("monitor.stat.items"), value: counts ? String(counts.service) : "—", tone: "text-fg" },
    { key: "unregistered", label: t("monitor.stat.unregistered"), value: counts ? String(counts.unregistered) : "—", tone: counts?.unregistered ? "text-state-warning" : "text-fg" },
  ];
  return (
    <div className="flex flex-col gap-3">
      <StatBand label={t("module.discovery")} stats={tiles} />
      <p className="flex flex-wrap items-center gap-2 text-xs text-fg-tertiary">
        {scan ? (
          <>
            <span>{t("monitor.lastScan", { when: format.relative(scan.finishedAt || scan.startedAt, now), at: format.dateTime(scan.startedAt) })}</span>
            <span>·</span>
            <span>{t("monitor.scanStats", { entries: scan.entries, findings: scan.findings, mode: scan.mode })}</span>
            {scan.complete ? null : <Badge tone="warning">{t("monitor.scanIncomplete")}</Badge>}
            {scan.error ? <span className="text-state-danger">{scan.error}</span> : null}
          </>
        ) : items ? (
          <span>{t("monitor.noScan")}</span>
        ) : null}
        {!openOnly ? null : <span className="ml-auto">{t("monitor.openOnlyHint")}</span>}
      </p>
    </div>
  );
}

function FindingsTable({ rows, total }: { rows: readonly Finding[]; total: number }) {
  const { t, format } = useI18n();
  const now = useNow();
  const kindLabel = useFindingKindLabel();
  const columns: Column<Finding>[] = [
    { key: "severity", header: t("monitor.col.severity"), cell: (f) => <Badge tone={f.severity === "warning" ? "warning" : "info"} dot>{f.severity === "warning" ? t("monitor.severity.warning") : f.severity === "info" ? t("monitor.severity.info") : f.severity}</Badge>, className: "w-20" },
    { key: "kind", header: t("monitor.col.kind"), cell: (f) => <span className="whitespace-nowrap text-fg-secondary">{kindLabel(f.kind)}</span> },
    {
      key: "subject",
      header: t("monitor.col.subject"),
      cell: (f) => (
        <span className="flex flex-col gap-0.5">
          <span className="break-all font-mono text-xs text-fg">{f.subject}</span>
          {f.detail ? <span className="text-xs text-fg-tertiary">{f.detail}</span> : null}
        </span>
      ),
    },
    { key: "declared", header: t("monitor.col.declared"), cell: (f) => (f.declared ? <Badge tone="neutral">{t("monitor.declared")}</Badge> : null) },
    { key: "seen", header: t("monitor.col.seen"), cell: (f) => <span className="flex flex-col whitespace-nowrap text-xs"><span className="text-fg-secondary">{format.relative(f.lastSeen, now)}</span><span className="text-fg-tertiary">{t("monitor.firstSeen", { at: format.dateTime(f.firstSeen) })}</span></span> },
    { key: "state", header: t("identity.col.state"), cell: (f) => (f.resolvedAt ? <Badge tone="success">{t("monitor.resolved", { when: format.relative(f.resolvedAt, now) })}</Badge> : <Badge tone="neutral" dot live>{t("monitor.state.openOne")}</Badge>) },
  ];
  return <DataTable label={t("monitor.view.findings")} columns={columns} rows={rows} rowKey={(f) => String(f.id)} rowTone={(f) => (f.resolvedAt ? "muted" : undefined)} empty={total ? t("audit.emptyFiltered") : t("monitor.findings.empty")} />;
}

/** 对指定路径做一次观察：复用扫描引擎，不单独建模会话。 */
function PathObserve() {
  const { t } = useI18n();
  const source = useMonitorSource();
  const [path, setPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ObserveResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await source.observe(path));
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label={t("monitor.observe.title")} className="mt-8 rounded-lg border border-line-subtle bg-surface p-4">
      <p className="type-label text-fg">{t("monitor.observe.title")}</p>
      <p className="mt-1 text-xs text-fg-tertiary">{t("monitor.observe.desc")}</p>
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (path) void run();
        }}
      >
        <div className="min-w-0 flex-1">
          <TextField label={t("monitor.observe.path")} mono value={path} onChange={(e) => setPath(e.target.value.trim())} placeholder="/aircreach/…" />
        </div>
        <Button type="submit" icon={<Eye aria-hidden className="size-3.5" />} loading={busy} unavailableReason={path ? undefined : t("monitor.observe.needPath")}>
          {t("monitor.observe.run")}
        </Button>
      </form>
      {error ? <p role="alert" className="mt-3 text-sm text-state-danger">{error}</p> : null}
      {result ? (
        <div className="mt-4 flex flex-col gap-2">
          <p className="flex items-center gap-2 text-sm">
            <span className="break-all font-mono text-fg">{result.path}</span>
            <Badge tone={CHECK_TONE[result.status] ?? "neutral"} dot>{result.status}</Badge>
          </p>
          <ul className="flex flex-col gap-1">
            {result.checks.map((c, i) => (
              <li key={i} className="flex items-baseline gap-2 text-xs">
                <Badge tone={CHECK_TONE[c.status] ?? "neutral"}>{c.status}</Badge>
                <span className="font-mono text-fg-secondary">{c.name}</span>
                <span className="text-fg-tertiary">{c.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/** 检查一个服务：声明的路径与端口、单元状态、稳定窗口（默认 10 秒）。只读，结果不落库。 */
function ServiceCheck() {
  const { t } = useI18n();
  const source = useMonitorSource();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const check = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await source.check(name));
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label={t("monitor.check.title")} className="mt-8 rounded-lg border border-line-subtle bg-surface p-4">
      <p className="type-label text-fg">{t("monitor.check.title")}</p>
      <p className="mt-1 text-xs text-fg-tertiary">{t("monitor.check.desc")}</p>
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name) void check();
        }}
      >
        <div className="min-w-0 flex-1 compact:max-w-sm">
          <TextField label={t("monitor.check.service")} mono value={name} onChange={(e) => setName(e.target.value.trim())} />
        </div>
        <Button type="submit" icon={<Stethoscope aria-hidden className="size-3.5" />} loading={busy} unavailableReason={name ? undefined : t("monitor.check.needName")}>
          {t("monitor.check.run")}
        </Button>
      </form>
      {error ? <p role="alert" className="mt-3 text-sm text-state-danger">{error}</p> : null}
      {result ? (
        <div className="mt-4 flex flex-col gap-2">
          <p className="flex items-center gap-2 text-sm">
            <span className="font-mono text-fg">{result.service}</span>
            <Badge tone={CHECK_TONE[result.status] ?? "neutral"} dot>{t(("monitor.check." + (CHECK_TONE[result.status] ? result.status : "unknown")) as "monitor.check.pass")}</Badge>
          </p>
          <ul className="flex flex-col gap-1">
            {result.checks.map((c, i) => (
              <li key={i} className="flex items-baseline gap-2 text-xs">
                <Badge tone={CHECK_TONE[c.status] ?? "neutral"}>{c.status}</Badge>
                <span className="font-mono text-fg-secondary">{c.name}</span>
                <span className="text-fg-tertiary">{c.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
