import { useState } from "react";
import { RefreshCw, ScanSearch, Stethoscope } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { formatDateTime, formatRelative } from "../../i18n/format";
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
import { useNavigation } from "../../routing";
import { useMonitorSource } from "./monitor-source-context";
import { FINDING_KINDS, ITEM_CATEGORIES, filterFindings, filterItems, modeText, type MonitorSearch } from "./model";
import type { CheckResult, Finding, ItemCategory, MonitorItem, ScanInfo } from "./source";

const ALL = "all";
const CHECK_TONE: Record<string, BadgeTone> = { pass: "success", warn: "warning", fail: "danger" };

/**
 * /monitoring：受管根目录的监视。发现（monitor.findings，默认只看未解决）与受管条目（monitor.items）两个视图，
 * 立即扫描（monitor.scan）、检查单个服务（monitor.check）。过滤都在客户端做，地址里记着。
 */
export function MonitoringPage({ search }: { search: MonitorSearch }) {
  const { t } = useI18n();
  const source = useMonitorSource();
  const { navigate } = useNavigation();
  const openOnly = search.state !== "all";
  const items = useResource((signal) => source.items(signal), [source]);
  const findings = useResource((signal) => source.findings(openOnly, signal), [source, openOnly]);
  const run = useRunAction();
  const setSearch = (patch: Partial<MonitorSearch>) => void navigate({ to: "/monitoring", search: { ...search, ...patch }, replace: true });
  const refresh = () => {
    items.reload();
    findings.reload();
  };
  const scan = async () => {
    if (await run(() => source.scan(), t("monitor.scanDone"))) refresh();
  };
  const title = t("module.monitoring");
  const view = search.view ?? "findings";
  return (
    <PageScaffold
      title={title}
      description={t("module.monitoring.desc")}
      eyebrow={t("nav.group.observe")}
      regionLabel={title}
      actions={
        <>
          <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={refresh}>
            {t("common.refresh")}
          </Button>
          <ActionButton op="monitor.scan" variant="primary" icon={<ScanSearch aria-hidden className="size-3.5" />} question={t("monitor.scanQuestion")} onRun={() => void scan()}>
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
            { key: "findings", label: t("monitor.view.findings"), to: "/monitoring", search: { ...search, view: undefined, category: undefined }, current: view === "findings" },
            { key: "items", label: t("monitor.view.items"), to: "/monitoring", search: { ...search, view: "items", state: undefined, severity: undefined, kind: undefined }, current: view === "items" },
          ]}
        />
      </div>
      {view === "findings" ? (
        <>
          <div className="mb-3 grid grid-cols-2 gap-3 compact:grid-cols-4 [&>*]:min-w-0">
            <Select label={t("monitor.filter.state")} value={search.state ?? "open"} onValueChange={(v) => setSearch({ state: v === "all" ? "all" : undefined })} options={[{ value: "open", label: t("monitor.state.open") }, { value: "all", label: t("monitor.state.all") }]} />
            <Select label={t("monitor.filter.severity")} value={search.severity ?? ALL} onValueChange={(v) => setSearch({ severity: v === ALL ? undefined : (v as MonitorSearch["severity"]) })} options={[{ value: ALL, label: t("audit.filter.all") }, { value: "warn", label: t("monitor.severity.warn") }, { value: "info", label: t("monitor.severity.info") }]} />
            <Select label={t("monitor.filter.kind")} value={search.kind ?? ALL} onValueChange={(v) => setSearch({ kind: v === ALL ? undefined : v })} options={[{ value: ALL, label: t("audit.filter.all") }, ...FINDING_KINDS.map((k) => ({ value: k, label: t(("monitor.kind." + k) as "monitor.kind.unregistered") }))]} />
            <TextField label={t("audit.filter.q")} value={search.q ?? ""} onChange={(e) => setSearch({ q: e.target.value || undefined })} placeholder={t("monitor.filter.qPlaceholder")} />
          </div>
          <ResourceView resource={findings}>{(all) => <FindingsTable rows={filterFindings(all, search)} total={all.length} />}</ResourceView>
        </>
      ) : (
        <ResourceView resource={items}>
          {(data) => (
            <>
              <div className="mb-3 grid grid-cols-2 gap-3 compact:grid-cols-4 [&>*]:min-w-0">
                <Select label={t("monitor.filter.category")} value={search.category ?? "registered"} onValueChange={(v) => setSearch({ category: v === "registered" ? undefined : (v as MonitorSearch["category"]) })} options={ITEM_CATEGORIES.map((c) => ({ value: c, label: t(("monitor.category." + c) as "monitor.category.registered") + " · " + data.items[c].length }))} />
                <div className="col-span-1 compact:col-span-3">
                  <TextField label={t("audit.filter.q")} value={search.q ?? ""} onChange={(e) => setSearch({ q: e.target.value || undefined })} placeholder={t("monitor.filter.itemsPlaceholder")} />
                </div>
              </div>
              <p className="mb-3 text-sm text-fg-tertiary">{t(("monitor.category." + (search.category ?? "registered") + ".desc") as "monitor.category.registered.desc")}</p>
              <ItemsTable rows={filterItems(data.items[(search.category ?? "registered") as ItemCategory], search)} />
            </>
          )}
        </ResourceView>
      )}
      <ServiceCheck />
    </PageScaffold>
  );
}

function Summary({ items, findings, openOnly }: { items: { items: Record<ItemCategory, readonly MonitorItem[]>; lastScan: ScanInfo | null } | null; findings: readonly Finding[] | null; openOnly: boolean }) {
  const { t, locale } = useI18n();
  const now = useNow();
  const open = findings?.filter((f) => !f.resolvedAt) ?? [];
  const scan = items?.lastScan;
  const tiles = [
    { key: "warn", label: t("monitor.stat.warn"), value: findings ? String(open.filter((f) => f.severity === "warn").length) : "—", tone: "text-state-warning" },
    { key: "info", label: t("monitor.stat.info"), value: findings ? String(open.filter((f) => f.severity !== "warn").length) : "—", tone: "text-state-info" },
    { key: "items", label: t("monitor.stat.items"), value: items ? String(items.items.registered.length) : "—", tone: "text-fg" },
    { key: "unregistered", label: t("monitor.stat.unregistered"), value: items ? String(items.items.unregistered.length) : "—", tone: items?.items.unregistered.length ? "text-state-warning" : "text-fg" },
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 compact:grid-cols-4">
        {tiles.map((s) => (
          <div key={s.key} className="rounded-lg border border-line-subtle bg-surface px-4 py-3">
            <p className="text-xs text-fg-tertiary">{s.label}</p>
            <p className={"type-metric mt-1 " + s.tone}>{s.value}</p>
          </div>
        ))}
      </div>
      <p className="flex flex-wrap items-center gap-2 text-xs text-fg-tertiary">
        {scan ? (
          <>
            <span>{t("monitor.lastScan", { when: formatRelative(locale, scan.finishedAt || scan.startedAt, now), at: formatDateTime(locale, scan.startedAt) })}</span>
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
  const { t, locale } = useI18n();
  const now = useNow();
  const known = (k: string) => (FINDING_KINDS as readonly string[]).includes(k);
  const columns: Column<Finding>[] = [
    { key: "severity", header: t("monitor.col.severity"), cell: (f) => <Badge tone={f.severity === "warn" ? "warning" : "info"} dot>{f.severity === "warn" ? t("monitor.severity.warn") : f.severity === "info" ? t("monitor.severity.info") : f.severity}</Badge>, className: "w-20" },
    { key: "kind", header: t("monitor.col.kind"), cell: (f) => <span className="whitespace-nowrap text-fg-secondary">{known(f.kind) ? t(("monitor.kind." + f.kind) as "monitor.kind.unregistered") : f.kind}</span> },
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
    { key: "seen", header: t("monitor.col.seen"), cell: (f) => <span className="flex flex-col whitespace-nowrap text-xs"><span className="text-fg-secondary">{formatRelative(locale, f.lastSeen, now)}</span><span className="text-fg-tertiary">{t("monitor.firstSeen", { at: formatDateTime(locale, f.firstSeen) })}</span></span> },
    { key: "state", header: t("identity.col.state"), cell: (f) => (f.resolvedAt ? <Badge tone="success">{t("monitor.resolved", { when: formatRelative(locale, f.resolvedAt, now) })}</Badge> : <Badge tone="neutral" dot live>{t("monitor.state.openOne")}</Badge>) },
  ];
  return <DataTable label={t("monitor.view.findings")} columns={columns} rows={rows} rowKey={(f) => String(f.id)} rowTone={(f) => (f.resolvedAt ? "muted" : undefined)} empty={total ? t("audit.emptyFiltered") : t("monitor.findings.empty")} />;
}

function ItemsTable({ rows }: { rows: readonly MonitorItem[] }) {
  const { t, locale } = useI18n();
  const columns: Column<MonitorItem>[] = [
    { key: "path", header: t("monitor.col.path"), cell: (i) => <span className="break-all font-mono text-xs text-fg">{i.path}</span> },
    { key: "kind", header: t("monitor.col.itemKind"), cell: (i) => <span className="text-xs text-fg-secondary">{i.kind || "—"}</span> },
    { key: "service", header: t("monitor.col.service"), cell: (i) => (i.service ? <span className="font-mono text-xs">{i.service}</span> : <span className="text-fg-tertiary">—</span>) },
    { key: "owner", header: t("monitor.col.owner"), cell: (i) => <span className="font-mono text-xs text-fg-secondary">{i.uid + ":" + i.gid}</span> },
    { key: "mode", header: t("monitor.col.mode"), cell: (i) => <span className="whitespace-nowrap font-mono text-xs text-fg-secondary">{modeText(i.mode, i.isDir)}</span> },
    { key: "seen", header: t("monitor.col.lastSeen"), cell: (i) => <span className="whitespace-nowrap font-mono text-xs text-fg-tertiary">{i.lastSeen ? formatDateTime(locale, i.lastSeen) : "—"}</span> },
  ];
  return <DataTable label={t("monitor.view.items")} columns={columns} rows={rows} rowKey={(i) => i.path} empty={t("monitor.items.empty")} />;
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
