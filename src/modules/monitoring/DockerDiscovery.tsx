import { useState } from "react";
import { clsx } from "clsx";
import { ArrowDownToLine, Boxes, Container, EyeOff, Eye, Radar, Settings2 } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { ActionButton } from "../../components/composite/ActionButton";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { describeCause, useAvailability } from "../../access";
import { useHostQuery, queryKeys, queryMatchers, matchHostDomain, useActionMutation } from "../../api";
import { useSources } from "../../app/sources-context";
import { unixSeconds, useNow } from "../../primitive/time";
import { AppLink, useCurrentHostId } from "../../routing";
import { useResolvedSetting, useSetSetting } from "../../settings";
import { adoptRefOf, sortPending } from "./model";
import { DISCOVERY_MODES, type DiscoveryMode, type DiscoveryRun, type PendingObject } from "./source";
import { useRuleLabel } from "./labels";
import { includesLiteral } from "../../primitive/includes-literal";

const OUTCOME_TONE: Record<string, BadgeTone> = { pending: "info", skipped: "warning", registered: "success", ignored: "neutral" };
const OUTCOMES = ["pending", "skipped", "registered", "ignored"] as const;

/**
 * Docker 自动发现（发现页的 Docker 视图）：模式（设置 discovery.docker.mode，这里直接切换，其余参数在系统设置的运维分类）、立即执行一次，
 * 以及发现看到的每个对象与处理结果。未被认领的对象可以一键收编（用发现的服务名交给收养向导，已自动登记的就是接管：转为收养并固定，发现不再刷新或回收），
 * 也可以让发现忽略它（compose/<项目> 或 container/<名字>）。
 */
export function DockerDiscovery() {
  const source = useSources().monitor;
  const pending = useHostQuery((n) => queryKeys.host.monitoring.pending(n), (signal) => source.pending(signal));
  const [last, setLast] = useState<DiscoveryRun | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <ModeCard pendingMode={pending.data?.mode ?? ""} ready={pending.data?.ready ?? null} lastRun={pending.data?.lastRun ?? 0} last={last} onRan={(r) => {
        setLast(r);
      }} />
      <ResourceView resource={pending}>{(data) => <PendingTable rows={sortPending(data.items)} />}</ResourceView>
    </div>
  );
}

const isMode = (v: unknown): v is DiscoveryMode => (DISCOVERY_MODES as readonly unknown[]).includes(v);

function ModeCard({ pendingMode, ready, lastRun, last, onRan }: { pendingMode: string; ready: boolean | null; lastRun: number; last: DiscoveryRun | null; onRan: (r: DiscoveryRun) => void }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const now = useNow();
  const source = useSources().monitor;
  const setSetting = useSetSetting();
  const resolved = useResolvedSetting("discovery.docker.mode");
  const write = useAvailability("setting.system.set", "discovery.docker.mode");
  const [draft, setDraft] = useState<DiscoveryMode | null>(null);
  const mode = isMode(resolved?.value) ? resolved.value : isMode(pendingMode) ? pendingMode : null;
  const shown = draft ?? mode;
  const reason = write.state === "unavailable" ? describeCause(write.cause, i18n) : write.state === "pending" ? t("access.pending") : !resolved ? t("monitor.docker.modeUnknown") : undefined;
  const saveMode = useActionMutation({
    mutationFn: (mode: DiscoveryMode) => setSetting("discovery.docker.mode", mode),
    success: (_d, mode) => t("monitor.docker.modeSaved", { mode: tKey(t, "monitor.docker.mode.", mode) }),
    invalidate: [queryMatchers.hostDiscoveryPending],
    onSuccess: () => setDraft(null),
  });
  const runDiscovery = useActionMutation({
    mutationFn: () => source.runDiscovery(),
    success: () => t("monitor.docker.runDone"),
    invalidate: [queryMatchers.hostDiscoveryPending, matchHostDomain("services", (k) => k[3] === "candidates")],
    onSuccess: (result) => onRan(result),
  });
  const apply = async () => {
    if (!draft) return;
    await saveMode.run(draft);
  };
  const runNow = async () => {
    await runDiscovery.run();
  };
  return (
    <section aria-label={t("monitor.docker.title")} className="overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) p-4 shadow-(--card-shadow)">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 type-label text-fg">
            <Radar aria-hidden className="size-4 text-accent-fg" />
            {t("monitor.docker.title")}
          </p>
          <p className="mt-1 max-w-2xl text-xs text-fg-tertiary">{shown ? tKey(t, "monitor.docker.mode.", shown, ".desc") : t("monitor.docker.desc")}</p>
        </div>
        <ActionButton op="service.discovery.run" icon={<Radar aria-hidden className="size-3.5" />} question={t("monitor.docker.runQuestion")} onRun={() => void runNow()}>
          {t("monitor.docker.run")}
        </ActionButton>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div role="radiogroup" aria-label={t("monitor.docker.mode")} aria-description={reason} className="inline-flex rounded-md border border-line-subtle bg-page p-0.5">
          {DISCOVERY_MODES.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={shown === m} aria-disabled={reason ? true : undefined} title={reason} onClick={() => (reason ? undefined : setDraft(m === mode ? null : m))}
              className={clsx("h-7 rounded-sm px-3 text-xs transition-colors duration-fast", shown === m ? "bg-raised text-fg shadow-raised" : "text-fg-tertiary hover:text-fg", reason && "cursor-not-allowed")}>
              {tKey(t, "monitor.docker.mode.", m)}
            </button>
          ))}
        </div>
        {draft ? (
          <ActionButton op="setting.system.set" resource="discovery.docker.mode" subject={tKey(t, "monitor.docker.mode.", draft)} variant="primary" question={t("monitor.docker.modeQuestion", { mode: tKey(t, "monitor.docker.mode.", draft) })} onRun={() => void apply()}>
            {t("monitor.docker.modeApply")}
          </ActionButton>
        ) : null}
        <AppLink to="/governance/settings/$category" params={{ category: "operations" }} search={{ scope: "system" }} className="inline-flex items-center gap-1.5 text-xs text-fg-secondary hover:text-fg">
          <Settings2 aria-hidden className="size-3.5" />
          {t("monitor.docker.settings")}
        </AppLink>
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-fg-tertiary">
        {ready === null ? null : ready ? <Badge tone="success" dot>{t("monitor.docker.ready")}</Badge> : <Badge tone="warning" dot>{t("monitor.docker.notReady")}</Badge>}
        <span>{lastRun ? t("monitor.docker.lastRun", { when: format.relative(unixSeconds(lastRun), now) }) : t("monitor.docker.neverRun")}</span>
        {last ? (
          <span className="font-mono">
            {t("monitor.docker.runSummary", { registered: last.registered.length, refreshed: last.refreshed.length, removed: last.removed.length, pending: last.pending, skipped: last.skipped })}
          </span>
        ) : null}
      </p>
      {last?.errors.length ? (
        <ul role="alert" className="mt-2 flex flex-col gap-0.5 text-xs text-state-danger">
          {last.errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      ) : null}
    </section>
  );
}

function PendingTable({ rows }: { rows: readonly PendingObject[] }) {
  const hostId = useCurrentHostId();
  const { t, format } = useI18n();
  const now = useNow();
  const rule = useRuleLabel();
  const source = useSources().monitor;
  const ignoreObject = useActionMutation({
    mutationFn: (o: PendingObject) => source.ignore(o.key, o.outcome === "ignored"),
    success: (_d, o) => t(o.outcome === "ignored" ? "monitor.docker.unignored" : "monitor.docker.ignored", { key: o.key }),
    invalidate: [queryMatchers.hostDiscoveryPending, matchHostDomain("services", (k) => k[3] === "candidates")],
  });
  const ignore = async (o: PendingObject) => {
    await ignoreObject.run(o);
  };
  const columns: Column<PendingObject>[] = [
    {
      key: "object",
      header: t("monitor.col.object"),
      priority: "primary",
      cell: (o) => (
        <span className="flex min-w-0 items-start gap-2">
          {o.kind === "project" ? <Boxes aria-hidden className="mt-0.5 size-3.5 shrink-0 text-state-info" /> : <Container aria-hidden className="mt-0.5 size-3.5 shrink-0 text-state-info" />}
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate font-mono text-xs text-fg">{o.key}</span>
            <span className="truncate font-mono text-2xs text-fg-tertiary">{[o.source, o.image, o.members.length ? t("monitor.docker.members", { n: o.members.length }) : "", o.status].filter(Boolean).join(" · ")}</span>
          </span>
        </span>
      ),
    },
    {
      key: "outcome",
      header: t("monitor.col.outcome"),
      cell: (o) => (
        <span className="flex flex-wrap items-center gap-1.5">
          {o.status === "gone" ? <Badge tone="danger" dot>{t("monitor.docker.gone")}</Badge> : <Badge tone={OUTCOME_TONE[o.outcome] ?? "neutral"} dot>{includesLiteral(OUTCOMES, o.outcome) ? tKey(t, "monitor.docker.outcome.", o.outcome) : o.outcome}</Badge>}
          {o.rule ? <span className="font-mono text-2xs text-fg-tertiary" title={rule(o.rule)}>{o.rule}</span> : null}
        </span>
      ),
    },
    {
      key: "service",
      header: t("monitor.col.service"),
      cell: (o) =>
        o.outcome === "registered" ? (
          <AppLink to="/hosts/$hostId/services/$name" params={{ hostId, name: o.service }} className="font-mono text-xs text-fg hover:text-accent-fg">
            {o.service}
          </AppLink>
        ) : (
          <span className="font-mono text-xs text-fg-secondary">{o.service || "—"}</span>
        ),
    },
    {
      key: "roots",
      header: t("monitor.col.roots"),
      priority: "secondary",
      cell: (o) =>
        o.roots.length ? (
          <span className="flex flex-wrap gap-1">
            {o.roots.map((r) => (
              <span key={r} className="rounded-sm border border-line-subtle bg-inset px-1.5 py-0.5 font-mono text-2xs text-fg-secondary">
                {r}
              </span>
            ))}
          </span>
        ) : (
          <span className="text-xs text-fg-tertiary">{t("monitor.docker.outsideRoots")}</span>
        ),
    },
    {
      key: "reason",
      header: t("monitor.col.reason"),
      priority: "secondary",
      cell: (o) => (
        <span className="flex flex-col gap-0.5 text-xs">
          {o.reason ? <span className="text-fg-secondary">{o.reason}</span> : null}
          {o.missingSince ? <span className="text-state-danger">{t("monitor.docker.missingSince", { when: format.relative(unixSeconds(o.missingSince), now) })}</span> : null}
          {o.outcome === "pending" && o.stableAt > now ? <span className="text-fg-tertiary">{t("monitor.docker.stableAt", { when: format.relative(unixSeconds(o.stableAt), now) })}</span> : null}
          {!o.reason && !o.missingSince && !(o.outcome === "pending" && o.stableAt > now) ? <span className="text-fg-tertiary">—</span> : null}
        </span>
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">{t("monitor.col.actions")}</span>,
      priority: "meta",
      cell: (o) => {
        const ref = adoptRefOf(o.key);
        const adoptable = ref && o.outcome !== "ignored" && o.status !== "gone";
        return (
          <span className="flex flex-wrap items-center justify-end gap-1.5">
            {adoptable ? (
              <AppLink to="/hosts/$hostId/services/adopt" params={{ hostId }} search={{ source: ref.source, ref: ref.ref, ...(o.service ? { target: o.service } : {}), step: "service" }} className="inline-flex h-7 items-center gap-1 rounded-md border border-accent/40 bg-accent-soft/60 px-2.5 text-xs font-medium text-accent-fg transition-colors hover:border-accent hover:bg-accent-soft">
                <ArrowDownToLine aria-hidden className="size-3.5" />
                {t(o.outcome === "registered" ? "monitor.docker.takeOver" : "monitor.docker.adopt")}
              </AppLink>
            ) : null}
            {o.status === "gone" ? null : (
              <ActionButton
                op="service.discovery.ignore"
                size="sm"
                variant="ghost"
                className={o.outcome === "ignored" ? "text-fg-secondary" : "text-fg-tertiary opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100"}
                icon={o.outcome === "ignored" ? <Eye aria-hidden className="size-3.5" /> : <EyeOff aria-hidden className="size-3.5" />}
                question={t(o.outcome === "ignored" ? "monitor.docker.unignoreQuestion" : "monitor.docker.ignoreQuestion", { key: o.key })}
                onRun={() => void ignore(o)}
              >
                {t(o.outcome === "ignored" ? "monitor.docker.unignore" : "monitor.docker.ignore")}
              </ActionButton>
            )}
          </span>
        );
      },
    },
  ];
  return <DataTable label={t("monitor.docker.objects")} columns={columns} rows={rows} rowKey={(o) => o.key} rowTone={(o) => (o.outcome === "ignored" ? "muted" : o.status === "gone" ? "danger" : undefined)} empty={t("monitor.docker.empty")} />;
}
