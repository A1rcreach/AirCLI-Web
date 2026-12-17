import { FilterBar } from "../../components/composite/FilterBar";
import { SearchInput } from "../../components/composite/SearchInput";
import { StatBand } from "../../components/composite/StatBand";
import { useState } from "react";
import { ChevronRight, Eye, RefreshCw, ScanSearch, Stethoscope } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";

import { PageScaffold } from "../../layout/PageScaffold";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { TabLinks } from "../../components/composite/TabLinks";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { Time } from "../../components/composite/Time";
import { useNavigation } from "../../routing";
import { useMonitorSource } from "./monitor-source-context";
import { FINDING_KINDS, ITEM_CATEGORIES, filterFindings, filterItems, modeText, type MonitorSearch } from "./model";
import type { CheckResult, Finding, ItemCategory, MonitorItem, ObserveResult, ScanInfo } from "./source";

const ALL = "all";
const CHECK_TONE: Record<string, BadgeTone> = { pass: "success", warning: "warning", fail: "danger" };
const DISCOVERY_PATH = "/services/discovery" as const;

/**
 * /services/discovery：服务域下的主机级发现与行为检查。
 * 行为发现（service.monitor.findings）与受管条目（service.discovery.items）两个视图；
 * 立即扫描、路径观察、检查单个服务；额外发现目录收在高级区，默认不展开。
 */
export function MonitoringPage({ search }: { search: MonitorSearch }) {
  const { t } = useI18n();
  const source = useMonitorSource();
  const { navigate } = useNavigation();
  const openOnly = search.state !== "all";
  const items = useResource((signal) => source.items(signal), [source]);
  const findings = useResource((signal) => source.findings(openOnly, signal), [source, openOnly]);
  const run = useRunAction();
  const setSearch = (patch: Partial<MonitorSearch>) => void navigate({ to: DISCOVERY_PATH, search: { ...search, ...patch }, replace: true });
  const refresh = () => {
    items.reload();
    findings.reload();
  };
  const scan = async () => {
    if (await run(() => source.scan(), t("monitor.scanDone"))) refresh();
  };
  const title = t("module.discovery");
  const view = search.view ?? "findings";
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
      <Summary items={items.status === "ready" ? items.data : null} findings={findings.status === "ready" ? findings.data : null} openOnly={openOnly} />
      <div className="mb-3 mt-6 flex flex-wrap items-center justify-between gap-3">
        <TabLinks
          label={title}
          tabs={[
            { key: "findings", label: t("monitor.view.findings"), to: DISCOVERY_PATH, search: { ...search, view: undefined, category: undefined }, current: view === "findings" },
            { key: "items", label: t("monitor.view.items"), to: DISCOVERY_PATH, search: { ...search, view: "items", state: undefined, severity: undefined, kind: undefined }, current: view === "items" },
          ]}
        />
      </div>
      {view === "findings" ? (
        <>
          <div className="mb-3">
          <FilterBar label={t("common.filter.label")} search={<SearchInput label={t("common.search")} clearLabel={t("common.search.clear")} value={search.q ?? ""} onChange={(q) => setSearch({ q: q || undefined })} placeholder={t("monitor.filter.qPlaceholder")} />}>
            <Select variant="filter" label={t("monitor.filter.state")} value={search.state ?? "open"} onValueChange={(v) => setSearch({ state: v === "all" ? "all" : undefined })} options={[{ value: "open", label: t("monitor.state.open") }, { value: "all", label: t("monitor.state.all") }]} />
            <Select variant="filter" label={t("monitor.filter.severity")} value={search.severity ?? ALL} onValueChange={(v) => setSearch({ severity: v === ALL ? undefined : (v as MonitorSearch["severity"]) })} options={[{ value: ALL, label: t("audit.filter.all") }, { value: "warning", label: t("monitor.severity.warning") }, { value: "info", label: t("monitor.severity.info") }]} />
            <Select variant="filter" label={t("monitor.filter.kind")} value={search.kind ?? ALL} onValueChange={(v) => setSearch({ kind: v === ALL ? undefined : v })} options={[{ value: ALL, label: t("audit.filter.all") }, ...FINDING_KINDS.map((k) => ({ value: k, label: t(("monitor.kind." + k) as "monitor.kind.external") }))]} />
          </FilterBar>
          </div>
          <ResourceView resource={findings}>{(all) => <FindingsTable rows={filterFindings(all, search)} total={all.length} />}</ResourceView>
        </>
      ) : (
        <ResourceView resource={items}>
          {(data) => (
            <>
              <div className="mb-3">
              <FilterBar label={t("common.filter.label")} search={<SearchInput label={t("common.search")} clearLabel={t("common.search.clear")} value={search.q ?? ""} onChange={(q) => setSearch({ q: q || undefined })} placeholder={t("monitor.filter.itemsPlaceholder")} />}>
                <Select variant="filter" label={t("monitor.filter.category")} value={search.category ?? "service"} onValueChange={(v) => setSearch({ category: v === "service" ? undefined : (v as MonitorSearch["category"]) })} options={ITEM_CATEGORIES.map((c) => ({ value: c, label: t(("monitor.category." + c) as "monitor.category.service") + " · " + data.items[c].length }))} />
              </FilterBar>
              </div>
              <p className="mb-3 text-sm text-fg-tertiary">{t(("monitor.category." + (search.category ?? "service") + ".desc") as "monitor.category.service.desc")}</p>
              <ItemsTable rows={filterItems(data.items[(search.category ?? "service") as ItemCategory], search)} />
            </>
          )}
        </ResourceView>
      )}
      <PathObserve />
      <ServiceCheck />
      <AdvancedDiscoveryRoots />
    </PageScaffold>
  );
}

function Summary({ items, findings, openOnly }: { items: { items: Record<ItemCategory, readonly MonitorItem[]>; lastScan: ScanInfo | null } | null; findings: readonly Finding[] | null; openOnly: boolean }) {
  const { t, format } = useI18n();
  const now = useNow();
  const open = findings?.filter((f) => !f.resolvedAt) ?? [];
  const scan = items?.lastScan;
  const tiles = [
    { key: "warning", label: t("monitor.stat.warning"), value: findings ? String(open.filter((f) => f.severity === "warning").length) : "—", tone: "text-state-warning" },
    { key: "info", label: t("monitor.stat.info"), value: findings ? String(open.filter((f) => f.severity !== "warning").length) : "—", tone: "text-state-info" },
    { key: "items", label: t("monitor.stat.items"), value: items ? String(items.items.service.length) : "—", tone: "text-fg" },
    { key: "external", label: t("monitor.stat.external"), value: items ? String(items.items.external.length) : "—", tone: items?.items.external.length ? "text-state-warning" : "text-fg" },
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
  const known = (k: string) => (FINDING_KINDS as readonly string[]).includes(k);
  const columns: Column<Finding>[] = [
    { key: "severity", header: t("monitor.col.severity"), cell: (f) => <Badge tone={f.severity === "warning" ? "warning" : "info"} dot>{f.severity === "warning" ? t("monitor.severity.warning") : f.severity === "info" ? t("monitor.severity.info") : f.severity}</Badge>, className: "w-20" },
    { key: "kind", header: t("monitor.col.kind"), cell: (f) => <span className="whitespace-nowrap text-fg-secondary">{known(f.kind) ? t(("monitor.kind." + f.kind) as "monitor.kind.external") : f.kind}</span> },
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

function ItemsTable({ rows }: { rows: readonly MonitorItem[] }) {
  const { t } = useI18n();
  const now = useNow();
  const columns: Column<MonitorItem>[] = [
    { key: "path", header: t("monitor.col.path"), cell: (i) => <span className="break-all font-mono text-xs text-fg">{i.path}</span> },
    { key: "kind", header: t("monitor.col.itemKind"), cell: (i) => <span className="text-xs text-fg-secondary">{i.kind || "—"}</span> },
    { key: "service", header: t("monitor.col.service"), cell: (i) => (i.service ? <span className="font-mono text-xs">{i.service}</span> : <span className="text-fg-tertiary">—</span>) },
    { key: "owner", header: t("monitor.col.owner"), cell: (i) => <span className="font-mono text-xs text-fg-secondary">{i.uid + ":" + i.gid}</span> },
    { key: "mode", header: t("monitor.col.mode"), cell: (i) => <span className="whitespace-nowrap font-mono text-xs text-fg-secondary">{modeText(i.mode, i.isDir)}</span> },
    { key: "seen", header: t("monitor.col.lastSeen"), cell: (i) => <span className="whitespace-nowrap font-mono text-xs text-fg-tertiary">{i.lastSeen ? <Time ts={i.lastSeen} now={now} /> : "—"}</span> },
  ];
  return <DataTable label={t("monitor.view.items")} columns={columns} rows={rows} rowKey={(i) => i.path} empty={t("monitor.items.empty")} />;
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

/** 额外发现目录：管理员高级选项，默认折叠；产品主路径仍是安装根下已启用的业务分类目录。 */
function AdvancedDiscoveryRoots() {
  const { t } = useI18n();
  const source = useMonitorSource();
  const run = useRunAction();
  const config = useResource((signal) => source.discoveryConfig(signal), [source]);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const current = config.status === "ready" ? config.data.directories.join("\n") : "";
  const value = draft ?? current;
  const save = async () => {
    const directories = value
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (await run(() => source.setDiscoveryConfig(directories), t("monitor.roots.saved"))) {
      setDraft(null);
      config.reload();
    }
  };
  return (
    <section aria-label={t("monitor.roots.title")} className="mt-8 overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) shadow-(--card-shadow)">
      <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-fg-secondary outline-none transition-colors duration-fast hover:bg-hover focus-visible:bg-hover" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <ChevronRight aria-hidden className={"size-4 text-fg-tertiary transition-transform duration-normal ease-spring " + (open ? "rotate-90" : "")} />
        <span className="font-medium text-fg">{t("monitor.roots.title")}</span>
        <Badge tone="neutral">{t("monitor.roots.badge")}</Badge>
      </button>
      {open ? (
        <div className="border-t border-line-subtle px-4 py-4 animate-disclosure-in">
          <p className="mb-3 text-xs text-fg-tertiary">{t("monitor.roots.desc")}</p>
          <ResourceView resource={config}>
            {() => (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className="type-label text-fg-secondary">{t("monitor.roots.directories")}</span>
                  <textarea
                    className="min-h-28 rounded-md border border-(--input-border) bg-(--input-bg) px-3 py-2 font-mono text-sm text-fg outline-none transition-[border-color,box-shadow] duration-fast focus:border-accent focus:shadow-(--focus-ring) narrow:text-xs"
                    value={value}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={t("monitor.roots.placeholder")}
                    spellCheck={false}
                  />
                </label>
                <div className="mt-3 flex justify-end">
                  <ActionButton op="service.discovery.config.set" variant="secondary" question={t("monitor.roots.question")} onRun={() => void save()} blocked={draft === null ? t("monitor.roots.unchanged") : undefined}>
                    {t("monitor.roots.save")}
                  </ActionButton>
                </div>
              </>
            )}
          </ResourceView>
        </div>
      ) : null}
    </section>
  );
}
