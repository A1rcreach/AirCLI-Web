import { clsx } from "clsx";
import { ArrowDownToLine, ArrowUpRight, Power, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { Button } from "../../components/base/Button";
import { Skeleton } from "../../components/base/Skeleton";
import { Time } from "../../components/composite/Time";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { SearchInput } from "../../components/composite/SearchInput";
import { StatBand } from "../../components/composite/StatBand";
import { NodeScopeBanner } from "../../components/composite/NodeScopeBanner";
import { dataOf, useResource, usePoll } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { describeCause, useAvailability } from "../../access";
import { AppLink, useNavigation } from "../../routing";
import { useNodeScope } from "../../node-scope";
import { EventStatusHint } from "../../events";
import { SpotlightCard } from "../../motion";
import { NewServiceButton } from "./CreateService";
import { useServiceEvents } from "./use-service-events";
import { PhaseOrb, RuntimeChip } from "./labels";
import { usePhaseLabel } from "./use-labels";
import { installedRuntimes } from "../runtimes/model";
import { useRuntimesSource } from "../runtimes/runtimes-source-context";
import { LIST_POLL_MS, bootEnabled, filterServices, isAutoObserved, openCandidates, isDrifted, phaseColor, phaseCounts, refName, type ServiceSearch } from "./model";
import { PHASES, type Phase, type Service } from "./source";
import { useServicesSource } from "./services-source-context";

/**
 * /services：全宽服务清单，移除旧版 SplitView 束缚，点击任一服务下钻进入全幅工作台。
 */
export function ServicesPage({ search }: { search: ServiceSearch }) {
  const { t } = useI18n();
  const source = useServicesSource();
  const runtimeSource = useRuntimesSource();
  const { nodeId } = useNodeScope();
  const { navigate } = useNavigation();
  const phaseLabel = usePhaseLabel();
  const run = useRunAction();

  const services = useResource((signal) => source.list(signal), [source, nodeId]);
  const probe = useResource((signal) => runtimeSource.list(signal), [runtimeSource, nodeId]);
  usePoll(services.reload, LIST_POLL_MS);
  useServiceEvents(services.reload);

  const all = dataOf(services) ?? [];
  const counts = phaseCounts(all);
  const probeMap = dataOf(probe) ?? {};
  const runtimes = installedRuntimes(probeMap);
  const stoppedRuntimes = Object.entries(probeMap).filter(([, v]) => v.state === "stopped");
  const shown = filterServices(all, search);

  const go = (next: ServiceSearch) => void navigate({ to: "/services", search: { ...next }, replace: true });

  const togglePhase = (p: Phase) => {
    const cur = search.phase ?? [];
    const next = cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p];
    go({ ...search, phase: next.length ? next : undefined });
  };

  const toggleRuntime = (r: string) => {
    const cur = search.runtime ?? [];
    const next = cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r];
    go({ ...search, runtime: next.length ? next : undefined });
  };

  const stats = [
    { key: "total", label: t("services.stat.total"), value: all.length, tone: "text-fg" },
    { key: "running", label: phaseLabel("running"), value: counts.get("running") ?? 0, tone: "text-state-success" },
    { key: "stopped", label: phaseLabel("stopped"), value: counts.get("stopped") ?? 0, tone: "text-fg-secondary" },
    { key: "problem", label: t("services.stat.attention"), value: (counts.get("failed") ?? 0) + (counts.get("degraded") ?? 0) + (counts.get("unknown") ?? 0), tone: "text-state-warning" },
  ];

  return (
    <PageScaffold
      title={t("module.services")}
      description={t("module.services.desc")}
      eyebrow={t("nav.group.operate")}
      regionLabel={t("module.services")}
      meta={<EventStatusHint />}
      hero
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <NewServiceButton />
          <AdoptEntry />
          <Button
            variant="ghost"
            size="sm"
            icon={<RefreshCw aria-hidden className={clsx("size-3.5", services.status === "loading" && "animate-spin")} />}
            onClick={services.reload}
          >
            {t("common.refresh")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <NodeScopeBanner />

        {stoppedRuntimes.map(([kind, st]) => (
          <div
            key={kind}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-state-warning/40 bg-state-warning-soft/45 px-4 py-2.5 text-sm"
          >
            <div className="flex items-center gap-2">
              <RuntimeChip runtime={kind} />
              <span className="text-fg-secondary">{st.reason || t("runtimes.state.stopped")}</span>
            </div>
            <ActionButton
              op="runtime.start"
              subject={kind}
              variant="primary"
              onRun={() =>
                void run(async () => {
                  await runtimeSource.start(kind);
                  probe.reload();
                }, t("runtimes.started", { runtime: kind }))
              }
            >
              {t("runtimes.start", { runtime: kind })}
            </ActionButton>
          </div>
        ))}

        {all.length > 0 ? <StatBand label={t("services.distribution")} stats={stats} /> : null}

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              className="min-w-64 flex-1"
              label={t("services.search")}
              clearLabel={t("services.search.clear")}
              placeholder={t("services.search.placeholder")}
              value={search.q ?? ""}
              onChange={(q) => go({ ...search, q: q || undefined })}
            />
            {runtimes.length > 1 ? (
              <div role="group" aria-label={t("services.filter.runtime")} className="flex flex-wrap items-center gap-1.5">
                {runtimes.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={search.runtime?.includes(r) ?? false}
                    onClick={() => toggleRuntime(r)}
                    className={clsx("rounded-full font-mono text-2xs transition-opacity", search.runtime?.includes(r) ? "ring-1 ring-accent" : "opacity-75 hover:opacity-100")}
                  >
                    <RuntimeChip runtime={r} />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {counts.size > 1 || search.phase?.length ? (
            <div role="group" aria-label={t("services.filter.phase")} className="flex flex-wrap gap-1.5">
              {PHASES.filter((p) => counts.has(p) || search.phase?.includes(p)).map((p) => {
                const on = search.phase?.includes(p) ?? false;
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={on}
                    onClick={() => togglePhase(p)}
                    className={clsx(
                      "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors duration-fast",
                      on ? "border-line-strong bg-selected text-fg" : "border-line-subtle text-fg-tertiary hover:border-line hover:text-fg-secondary",
                    )}
                  >
                    <PhaseOrb phase={p} size="sm" />
                    {phaseLabel(p)}
                    <span className="font-mono text-2xs text-fg-tertiary">{counts.get(p) ?? 0}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {services.status === "loading" && all.length === 0 ? (
          <div className="grid grid-cols-1 gap-3 narrow:grid-cols-2 wide:grid-cols-3" role="status" aria-label={t("common.loading")}>
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : services.status === "error" && !dataOf(services) ? (
          <ErrorCallout error={services.error} onRetry={services.reload} />
        ) : shown.length === 0 ? (
          <div className="rounded-(--card-radius) border border-dashed border-line-subtle py-14 text-center text-sm text-fg-tertiary">
            {all.length === 0 ? t("services.empty") : t("services.emptyFiltered")}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 narrow:grid-cols-2 wide:grid-cols-3">
            {shown.map((s) => (
              <ServiceCard key={s.name} service={s} search={search} />
            ))}
          </div>
        )}
      </div>
    </PageScaffold>
  );
}

function ServiceCard({ service: s, search }: { service: Service; search: ServiceSearch }) {
  const { t } = useI18n();
  const phaseLabel = usePhaseLabel();
  const boot = bootEnabled(s);
  const drift = isDrifted(s);
  const now = useNow();

  return (
    <AppLink to="/services/$name" params={{ name: s.name }} search={{ ...search }} className="group block outline-none">
      <SpotlightCard className="h-full p-4 transition-transform duration-fast group-hover:-translate-y-0.5">
        <span
          aria-hidden
          className="absolute inset-x-4 top-0 h-px opacity-50 transition-opacity group-hover:opacity-100"
          style={{ background: `linear-gradient(90deg, transparent, ${phaseColor(s.phase)}, transparent)` }}
        />
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <PhaseOrb phase={s.phase} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-mono text-sm font-semibold text-fg group-hover:text-accent-fg">{s.name}</span>
                {drift ? (
                  <span className="shrink-0 rounded-full bg-state-warning-soft px-1.5 text-2xs text-state-warning">{t("services.drift")}</span>
                ) : null}
                {isAutoObserved(s) ? (
                  <span className="shrink-0 rounded-full bg-state-info-soft px-1.5 text-2xs text-state-info">{t("services.auto")}</span>
                ) : null}
              </div>
              <p className="mt-0.5 truncate text-xs text-fg-tertiary">
                {phaseLabel(s.phase)}
                {refName(s.ref) ? ` · ${s.docker ? s.docker.image : refName(s.ref)}` : ""}
              </p>
            </div>
          </div>
          <ArrowUpRight aria-hidden className="size-4 shrink-0 text-fg-disabled transition-transform duration-fast group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent-fg" />
        </div>

        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-line-subtle pt-2.5 text-2xs text-fg-tertiary">
          <div className="flex items-center gap-2">
            <RuntimeChip runtime={s.runtime} />
            {boot !== null ? (
              <span className={clsx("inline-flex items-center gap-1", boot ? "text-accent-fg" : "text-fg-tertiary")}>
                <Power aria-hidden className="size-3" />
                {boot ? t("services.boot.on") : t("services.boot.off")}
              </span>
            ) : null}
          </div>
          {s.changedAt > 0 ? <Time ts={s.changedAt} now={now} /> : null}
        </div>
      </SpotlightCard>
    </AppLink>
  );
}

function AdoptEntry() {
  const i18n = useI18n();
  const { t } = i18n;
  const a = useAvailability("service.candidates");
  const { navigate } = useNavigation();
  const reason = a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined;
  return (
    <Button
      variant="secondary"
      size="sm"
      icon={<ArrowDownToLine aria-hidden className="size-3.5" />}
      unavailableReason={reason}
      onClick={() => void navigate({ to: "/services/adopt" })}
    >
      {t("services.adopt")}
      {a.state === "available" ? <CandidateCount /> : null}
    </Button>
  );
}

function CandidateCount() {
  const source = useServicesSource();
  const { nodeId } = useNodeScope();
  const candidates = useResource((signal) => source.candidates(signal), [source, nodeId]);
  const n = openCandidates(dataOf(candidates)?.candidates ?? []).length;
  return n ? <span className="ml-0.5 rounded-full bg-accent px-1.5 font-mono text-2xs leading-4 text-fg-on-accent">{n}</span> : null;
}
