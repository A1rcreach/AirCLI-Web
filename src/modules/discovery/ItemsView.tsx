import { useState } from "react";
import { Boxes, Container, Layers } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { Select } from "../../components/base/Select";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { QueueKeyHintBar } from "../../domain-ui/composite/QueueDetail";
import { useQueueNavigation } from "../../components/composite/use-queue-navigation";
import { ItemDetailDrawer } from "./DiscoveryDetailDrawer";
import { FilterBar } from "../../components/composite/FilterBar";
import { SearchInput } from "../../components/composite/SearchInput";
import { Time } from "../../domain-ui/composite/Time";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { AppLink, useCurrentHostId } from "../../navigation";
import { ITEM_CATEGORIES, categoryCounts, filterItems, modeText, sortObjects, type MonitorSearch } from "./model";
import type { DiscoveryObject, ItemCategory, MonitorItem, DiscoveryItems } from "./source";
import { useRuleLabel } from "./labels";

const ALL = "all";
const CATEGORY_TONE: Record<string, BadgeTone> = { service: "success", explained: "info", unregistered: "warning", group: "neutral", ignored: "neutral" };
/**
 * 目录归属：服务根下每个条目归到哪一类、由哪条规则判定、归谁（服务目录与被覆盖的是受管，未登记运行时对象的锚点解释的是关联目录，
 * 剩下的是未登记；分组目录和忽略的单列）。同一个目录可以被几个服务覆盖（全列出）；被运行时对象解释的目录不再单独报告，对象只报一次（下面的运行时对象）。
 */
export function ItemsView({ data, search, setSearch }: { data: DiscoveryItems; search: MonitorSearch; setSearch: (patch: Partial<MonitorSearch>) => void }) {
  const { t } = useI18n();
  const category: ItemCategory = search.category ?? "service";
  const counts = categoryCounts(data.items, search.root);
  const root = data.roots.find((r) => r.name === search.root);
  return (
    <>
      <div className="mb-3">
        <FilterBar label={t("common.filter.label")} search={<SearchInput label={t("common.search")} clearLabel={t("common.search.clear")} value={search.q ?? ""} onChange={(q) => setSearch({ q: q || undefined })} placeholder={t("monitor.filter.itemsPlaceholder")} />}>
          <Select variant="filter" label={t("monitor.filter.category")} value={category} onValueChange={(v) => setSearch({ category: v === "service" ? undefined : v })} options={ITEM_CATEGORIES.map((c) => ({ value: c, label: tKey(t, "monitor.category.", c) + " · " + counts[c] }))} />
          <Select variant="filter" label={t("monitor.filter.root")} value={search.root ?? ALL} onValueChange={(v) => setSearch({ root: v === ALL ? undefined : v })} options={[{ value: ALL, label: t("monitor.filter.allRoots") }, ...data.roots.map((r) => ({ value: r.name, label: r.name + " · " + tKey(t, "monitor.roots.mode.", r.mode === "watch" ? "watch" : "managed") }))]} />
        </FilterBar>
      </div>
      <p className="mb-3 text-sm text-fg-tertiary">
        {tKey(t, "monitor.category.", category, ".desc")}
        {root ? <span className="ml-1 font-mono text-xs">{root.path + " · " + root.pattern}</span> : null}
      </p>
      <ItemsTable rows={filterItems(data.items, search)} />
      <ObjectsSection objects={data.objects} />
    </>
  );
}

function ItemsTable({ rows }: { rows: readonly MonitorItem[] }) {
  const { t } = useI18n();
  const now = useNow();
  const rule = useRuleLabel();
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const selected = rows.find((i) => i.path === selectedPath) ?? null;
  const nav = useQueueNavigation({
    id: "discovery.items",
    items: rows,
    getKey: (i) => i.path,
    activeKey: selected ? selected.path : null,
    onActivate: (i) => setSelectedPath(i.path),
    onDeactivate: () => setSelectedPath(null),
    actionKey: { key: "c", run: (i) => void navigator.clipboard?.writeText(i.path) },
  });
  const columns: Column<MonitorItem>[] = [
    {
      key: "path",
      header: t("monitor.col.path"),
      priority: "primary",
      cell: (i) => (
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="break-all font-mono text-xs text-fg">{i.path}</span>
          <span className="font-mono text-2xs text-fg-tertiary">{[i.root, i.group].filter(Boolean).join(" / ")}</span>
        </span>
      ),
    },
    {
      key: "rule",
      header: t("monitor.col.rule"),
      cell: (i) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge tone={CATEGORY_TONE[i.category] ?? "neutral"} dot>{rule(i.rule)}</Badge>
          {i.severity === "warning" ? <Badge tone="warning">{t("monitor.severity.warning")}</Badge> : null}
          {i.truncated ? <Badge tone="neutral">{t("monitor.truncated")}</Badge> : null}
        </span>
      ),
    },
    { key: "owner", header: t("monitor.col.attribution"), cell: (i) => <Attribution item={i} /> },
    { key: "uid", header: t("monitor.col.owner"), priority: "omit", cell: (i) => <span className="font-mono text-xs text-fg-secondary">{i.uid + ":" + i.gid}</span> },
    { key: "mode", header: t("monitor.col.mode"), priority: "meta", cell: (i) => <span className="whitespace-nowrap font-mono text-xs text-fg-secondary">{modeText(i.mode, i.isDir)}</span> },
    { key: "seen", header: t("monitor.col.lastSeen"), priority: "omit", cell: (i) => <span className="whitespace-nowrap font-mono text-xs text-fg-tertiary">{i.lastSeen ? <Time ts={unixSeconds(i.lastSeen)} now={now} /> : "—"}</span> },
  ];
  return (
    <>
      {rows.length > 0 ? (
        <div className="mb-1.5 flex justify-end">
          <QueueKeyHintBar />
        </div>
      ) : null}
      <DataTable
        label={t("monitor.view.items")}
        columns={columns}
        rows={rows}
        rowKey={(i) => i.path}
        selectedKey={selected ? selected.path : null}
        focusedKey={nav.focusedKey}
        onSelect={(i) => setSelectedPath(i.path)}
        empty={t("monitor.items.empty")}
      />
      <ItemDetailDrawer
        item={selected}
        onClose={() => setSelectedPath(null)}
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

/** 归属：覆盖它的服务（可能不止一个），或解释它的运行时对象；都没有时写“无人登记” */
function Attribution({ item: i }: { item: MonitorItem }) {
  const { t } = useI18n();
  const hostId = useCurrentHostId();
  if (i.services.length) {
    return (
      <span className="flex flex-col gap-1">
        <span className="flex flex-wrap gap-1">
          {i.services.map((s) => (
            <AppLink key={s} to="/hosts/$hostId/services/$name" params={{ hostId, name: s }} className="rounded-sm bg-inset px-1.5 font-mono text-xs text-fg hover:text-accent-fg">
              {s}
            </AppLink>
          ))}
        </span>
        {i.services.length > 1 ? <span className="text-2xs text-fg-tertiary">{t("monitor.sharedBy", { n: i.services.length })}</span> : null}
      </span>
    );
  }
  if (i.object) return <span className="font-mono text-xs text-state-info">{i.object}</span>;
  return <span className="text-xs text-fg-tertiary">{i.category === "unregistered" ? t("monitor.nobody") : "—"}</span>;
}

/** 扫描看到的运行时对象：还没被认领的（待确认）在前；它们锚定的目录归为关联目录，不再重复报告 */
function ObjectsSection({ objects }: { objects: readonly DiscoveryObject[] }) {
  const { t } = useI18n();
  const hostId = useCurrentHostId();
  const rule = useRuleLabel();
  if (!objects.length) return null;
  const columns: Column<DiscoveryObject>[] = [
    {
      key: "object",
      header: t("monitor.col.object"),
      priority: "primary",
      cell: (o) => (
        <span className="flex min-w-0 items-center gap-2">
          {o.kind === "project" ? <Boxes aria-hidden className="size-3.5 shrink-0 text-state-info" /> : o.kind === "workload" ? <Layers aria-hidden className="size-3.5 shrink-0 text-state-info" /> : <Container aria-hidden className="size-3.5 shrink-0 text-state-info" />}
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-mono text-xs text-fg">{o.key}</span>
            {o.project ? <span className="truncate font-mono text-2xs text-fg-tertiary">{t("monitor.objects.member", { project: o.project })}</span> : null}
          </span>
        </span>
      ),
    },
    { key: "rule", header: t("monitor.col.rule"), cell: (o) => <Badge tone={o.service ? "success" : "info"} dot>{rule(o.rule)}</Badge> },
    {
      key: "service",
      header: t("monitor.col.attribution"),
      cell: (o) =>
        o.service ? (
          <AppLink to="/hosts/$hostId/services/$name" params={{ hostId, name: o.service }} className="font-mono text-xs text-fg hover:text-accent-fg">
            {o.service}
          </AppLink>
        ) : (
          <span className="text-xs text-fg-tertiary">{o.reason || t("monitor.objects.unclaimed")}</span>
        ),
    },
    { key: "anchors", header: t("monitor.col.anchors"), priority: "omit", cell: (o) => <span className="flex flex-col gap-0.5 font-mono text-2xs text-fg-secondary">{o.anchors.length ? o.anchors.map((a) => <span key={a} className="break-all">{a}</span>) : "—"}</span> },
  ];
  return (
    <section aria-label={t("monitor.objects.title")} className="mt-8">
      <h2 className="type-label text-fg">{t("monitor.objects.title")}</h2>
      <p className="mb-3 mt-1 text-xs text-fg-tertiary">{t("monitor.objects.desc")}</p>
      <DataTable label={t("monitor.objects.title")} columns={columns} rows={sortObjects(objects)} rowKey={(o) => o.key} />
    </section>
  );
}
