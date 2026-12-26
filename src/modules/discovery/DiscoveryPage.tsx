import { FilterBar } from "../../components/composite/FilterBar";
import { SearchInput } from "../../components/composite/SearchInput";
import { useState } from "react";
import { Eye, RefreshCw, ScanSearch, Stethoscope } from "lucide-react";
import * as m from "motion/react-m";
import { errorDetail } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { PageScaffold } from "../../layout/PageScaffold";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { QueueKeyHintBar } from "../../domain-ui/composite/QueueDetail";
import { useQueueNavigation } from "../../components/composite/use-queue-navigation";
import { FindingDetailDrawer } from "./DiscoveryDetailDrawer";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import { TabLinks } from "../../domain-ui/composite/TabLinks";
import { NodeScopeBanner } from "../../domain-ui/composite/NodeScopeBanner";
import { ActionButton } from "../../domain-ui/composite/ActionButton";
import { KpiTile, MetricIcon } from "../../components/visual";
import { SPRING_SNAPPY } from "../../runtime/motion";
import { useHostQuery, queryKeys, queryMatchers, useActionMutation } from "../../api";
import { useSources } from "../../ports";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { useCurrentHostId, useNavigation } from "../../navigation";
import { FINDING_KINDS, categoryCounts, filterFindings, type DiscoveryView, type MonitorSearch } from "./model";
import { managedScope, type CheckResult, type Finding, type ObserveResult } from "./source";
import { ItemsView } from "./ItemsView";
import { DockerDiscovery } from "./DockerDiscovery";
import { RootsView } from "./RootsView";
import { ScanPanel } from "./ScanPanel";
import { TopologyWorkspace } from "../../domain-ui/topology";
import { useTopologyData } from "./use-topology-data";
import { useFindingKindLabel } from "./labels";

const ALL = "all";
const CHECK_TONE: Record<string, BadgeTone> = { pass: "success", warning: "warning", fail: "danger" };
const DISCOVERY_PATH = "/hosts/$hostId/discovery" as const;

/**
 * /discovery：宿主机级发现与行为监控。五个视图：
 * 行为发现（service.monitor.findings）、目录归属（service.discovery.items：服务根下每个条目归谁、由哪条规则判定）、
 * Docker 自动发现（service.discovery.pending / ignore / run，模式即设置 discovery.docker.mode）、
 * 正在触发的指标告警（service.monitor.alerts）与服务根（service.discovery.config）。
 * 页头的“立即扫描”扫受管根（默认范围）；按范围扫描、路径观察、检查单个服务跟着发现与归属两个视图。
 */

export function DiscoveryPage({ search }: { search: MonitorSearch }) {
  const { t, format } = useI18n();
  const source = useSources().discovery;
  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const now = useNow();
  const openOnly = search.state !== "all";
  const view: DiscoveryView = search.view ?? "findings";
  const items = useHostQuery((n) => queryKeys.host.discovery.items(n), (signal) => source.items(signal));
  const findings = useHostQuery((n) => queryKeys.host.discovery.findings(n, openOnly), (signal) => source.findings(openOnly, signal));
  const topology = useTopologyData({ enabled: view === "topology" });
  const scanManaged = useActionMutation({
    mutationFn: () => source.scan(managedScope()),
    success: () => t("monitor.scanDone"),
    invalidate: [queryMatchers.hostDiscovery],
  });
  const setSearch = (patch: Partial<MonitorSearch>) => void navigate({ to: DISCOVERY_PATH, params: { hostId }, search: { ...search, ...patch }, replace: true });
  const refresh = () => {
    if (view === "topology") {
      topology.reload();
      return;
    }
    items.reload();
    findings.reload();
  };
  const scan = async () => {
    await scanManaged.run();
  };
  const title = t("module.discovery");
  const tab = (key: DiscoveryView) => ({
    key,
    label: tKey(t, "monitor.view.", key),
    to: DISCOVERY_PATH,
    params: { hostId },
    search:
      key === "findings"
        ? { state: search.state, severity: search.severity, kind: search.kind, q: search.q }
        : key === "items"
          ? { view: key, category: search.category, root: search.root, q: search.q }
          : key === "topology"
            ? { view: key, focus: search.focus }
            : { view: key },
    current: view === key,
  });

  const open = findings.data?.filter((f) => !f.resolvedAt) ?? [];
  const counts = items.data ? categoryCounts(items.data.items, undefined) : null;
  const scanInfo = items.data?.lastScan;

  return (
    <PageScaffold
      title={title}
      description={t("module.discovery.desc")}
      regionLabel={title}
      meta={
        scanInfo ? (
          <span className="inline-flex flex-wrap items-center gap-1.5 font-mono text-2xs text-fg-tertiary">
            <span>{t("monitor.lastScan", { when: format.relative(unixSeconds(scanInfo.finishedAt || scanInfo.startedAt), now), at: format.dateTime(unixSeconds(scanInfo.startedAt)) })}</span>
            {!scanInfo.complete ? <Badge tone="warning">{t("monitor.scanIncomplete")}</Badge> : null}
            {scanInfo.error ? <span className="text-state-danger">{scanInfo.error}</span> : null}
          </span>
        ) : items.data ? (
          <span className="text-2xs text-fg-tertiary">{t("monitor.noScan")}</span>
        ) : null
      }
      actions={
        <>
          <Button size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={refresh}>
            {t("common.refresh")}
          </Button>
          <ActionButton op="service.monitor.scan" variant="primary" icon={<ScanSearch aria-hidden className="size-3.5" />} question={t("monitor.scanQuestion")} onRun={() => void scan()}>
            {t("monitor.scan")}
          </ActionButton>
        </>
      }
      toolbar={
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <TabLinks label={title} tabs={[tab("findings"), tab("items"), tab("docker"), tab("topology"), tab("roots")]} />
          <div aria-label={t("module.discovery")} className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
            <span className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-inset/60 px-2 py-0.5 text-fg-secondary">
              <span aria-hidden className="size-1.5 rounded-full bg-state-warning" />
              {t("monitor.stat.warning")} <strong className="text-state-warning">{findings.data ? open.filter((f) => f.severity === "warning").length : "—"}</strong>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-inset/60 px-2 py-0.5 text-fg-secondary">
              <span aria-hidden className="size-1.5 rounded-full bg-state-info" />
              {t("monitor.stat.info")} <strong className="text-state-info">{findings.data ? open.filter((f) => f.severity !== "warning").length : "—"}</strong>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-inset/60 px-2 py-0.5 text-fg-secondary">
              {t("monitor.stat.items")} <strong className="text-fg">{counts ? counts.service : "—"}</strong>
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-line-subtle bg-inset/60 px-2 py-0.5 text-fg-secondary">
              {t("monitor.stat.unregistered")}{" "}
              <strong className={counts?.unregistered ? "text-state-warning" : "text-fg"}>{counts ? counts.unregistered : "—"}</strong>
            </span>
          </div>
        </div>
      }
    >
      <NodeScopeBanner />
      {view !== "topology" ? (
      <m.section
        aria-label={t("module.discovery")}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING_SNAPPY}
        className="mb-3.5 grid grid-cols-2 gap-2.5 narrow:grid-cols-4"
      >
        <KpiTile
          label={t("monitor.state.open")}
          value={open.length}
          tone={open.length > 0 ? "warning" : "success"}
          icon="alerts"
          iconTinted
          active={view === "findings" && openOnly}
          onClick={() => void navigate({ to: DISCOVERY_PATH, params: { hostId }, search: { state: undefined } })}
        />
        <KpiTile
          label={t("monitor.view.findings")}
          value={findings.data?.length ?? 0}
          icon="audit"
          iconTinted
          active={view === "findings" && !openOnly}
          onClick={() => void navigate({ to: DISCOVERY_PATH, params: { hostId }, search: { state: "all" } })}
        />
        <KpiTile
          label={t("monitor.view.items")}
          value={items.data?.items.length ?? 0}
          icon="services"
          iconTinted
          active={view === "items"}
          onClick={() => void navigate({ to: DISCOVERY_PATH, params: { hostId }, search: { view: "items" } })}
        />
        <KpiTile
          label={t("monitor.view.roots")}
          value={counts ? counts.service : 0}
          tone="accent"
          icon="security"
          iconTinted
          active={view === "roots"}
          onClick={() => void navigate({ to: DISCOVERY_PATH, params: { hostId }, search: { view: "roots" } })}
        />
      </m.section>
      ) : null}
      {view === "findings" ? (
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <FilterBar
                label={t("common.filter.label")}
                search={
                  <SearchInput
                    label={t("common.search")}
                    clearLabel={t("common.search.clear")}
                    value={search.q ?? ""}
                    onChange={(q) => setSearch({ q: q || undefined })}
                    placeholder={t("monitor.filter.qPlaceholder")}
                  />
                }
              >
                <Select
                  variant="filter"
                  label={t("monitor.filter.state")}
                  value={openOnly ? "open" : "all"}
                  onValueChange={(v) => setSearch({ state: v === "all" ? "all" : undefined })}
                  options={[
                    { value: "open", label: t("monitor.state.open") },
                    { value: "all", label: t("monitor.state.all") },
                  ]}
                />
                <Select
                  variant="filter"
                  label={t("monitor.filter.severity")}
                  value={search.severity ?? ALL}
                  onValueChange={(v) => setSearch({ severity: v === ALL ? undefined : v })}
                  options={[
                    { value: ALL, label: t("audit.filter.all") },
                    { value: "warning", label: t("monitor.severity.warning") },
                    { value: "info", label: t("monitor.severity.info") },
                  ]}
                />
                <Select
                  variant="filter"
                  label={t("monitor.filter.kind")}
                  value={search.kind ?? ALL}
                  onValueChange={(v) => setSearch({ kind: v === ALL ? undefined : v })}
                  options={[
                    { value: ALL, label: t("audit.filter.all") },
                    ...FINDING_KINDS.map((k) => ({ value: k, label: tKey(t, "monitor.kind.", k) })),
                  ]}
                />
              </FilterBar>
            </div>
            {openOnly ? <span className="text-2xs text-fg-tertiary">{t("monitor.openOnlyHint")}</span> : null}
          </div>
          <ResourceView resource={findings}>{(all) => <FindingsTable rows={filterFindings(all, search)} total={all.length} />}</ResourceView>
        </div>
      ) : view === "items" ? (
        <ResourceView resource={items}>{(data) => <ItemsView data={data} search={search} setSearch={setSearch} />}</ResourceView>
      ) : view === "docker" ? (
        <DockerDiscovery />
      ) : view === "topology" ? (
        <TopologyWorkspace
          graph={topology.graph}
          loading={topology.loading}
          hasAnySource={topology.hasAnySource}
          focusedId={search.focus ?? null}
          onFocusChange={(focus) => setSearch({ view: "topology", focus: focus ?? undefined })}
        />
      ) : (
        <RootsView onSaved={items.reload} />
      )}
      {view === "findings" || view === "items" ? (
        <div className="mt-6 grid grid-cols-1 gap-4 compact:grid-cols-2">
          {items.data ? <div className="compact:col-span-2"><ScanPanel roots={items.data.roots} onDone={refresh} /></div> : null}
          <PathObserve />
          <ServiceCheck />
        </div>
      ) : null}
    </PageScaffold>
  );
}


function FindingsTable({ rows, total }: { rows: readonly Finding[]; total: number }) {
  const { t, format } = useI18n();
  const now = useNow();
  const kindLabel = useFindingKindLabel();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find((f) => String(f.id) === selectedId) ?? null;
  const nav = useQueueNavigation({
    id: "discovery.findings",
    items: rows,
    getKey: (f) => String(f.id),
    activeKey: selected ? String(selected.id) : null,
    onActivate: (f) => setSelectedId(String(f.id)),
    onDeactivate: () => setSelectedId(null),
    actionKey: { key: "c", run: (f) => void navigator.clipboard?.writeText(f.subject) },
  });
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
    { key: "seen", header: t("monitor.col.seen"), cell: (f) => <span className="flex flex-col whitespace-nowrap text-xs"><span className="text-fg-secondary">{format.relative(unixSeconds(f.lastSeen), now)}</span><span className="text-fg-tertiary">{t("monitor.firstSeen", { at: format.dateTime(unixSeconds(f.firstSeen)) })}</span></span> },
    { key: "state", header: t("identity.col.state"), cell: (f) => (f.resolvedAt ? <Badge tone="success">{t("monitor.resolved", { when: format.relative(unixSeconds(f.resolvedAt), now) })}</Badge> : <Badge tone="neutral" dot live>{t("monitor.state.openOne")}</Badge>) },
  ];
  return (
    <>
      {rows.length > 0 ? (
        <div className="mb-1.5 flex justify-end">
          <QueueKeyHintBar />
        </div>
      ) : null}
      <DataTable
        label={t("monitor.view.findings")}
        columns={columns}
        rows={rows}
        rowKey={(f) => String(f.id)}
        selectedKey={selected ? String(selected.id) : null}
        focusedKey={nav.focusedKey}
        onSelect={(f) => setSelectedId(String(f.id))}
        rowTone={(f) => (f.resolvedAt ? "muted" : undefined)}
        empty={total ? t("audit.emptyFiltered") : t("monitor.findings.empty")}
      />
      <FindingDetailDrawer
        finding={selected}
        onClose={() => setSelectedId(null)}
        stepper={{
          index: nav.activeIndex,
          total: nav.total,
          hasPrev: nav.hasPrev,
          hasNext: nav.hasNext,
          onPrev: nav.goPrev,
          onNext: nav.goNext,
        }}
      />
    </>
  );
}

/** 对指定路径做一次观察：复用扫描引擎，不单独建模会话。 */
function PathObserve() {
  const { t, text } = useI18n();
  const source = useSources().discovery;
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
      setError(errorDetail(err, text));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label={t("monitor.observe.title")} className="rounded-lg border border-line-subtle bg-surface p-4">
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
  const { t, text } = useI18n();
  const source = useSources().discovery;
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
      setError(errorDetail(err, text));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label={t("monitor.check.title")} className="hairline-top rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) p-4 shadow-(--card-shadow) backdrop-blur-(--surface-blur)">
      <div className="flex items-center gap-2">
        <MetricIcon kind="security" tinted size="sm" />
        <p className="type-label text-fg">{t("monitor.check.title")}</p>
      </div>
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
