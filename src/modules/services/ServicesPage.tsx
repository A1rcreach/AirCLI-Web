import { clsx } from "clsx";
import { ArrowDownToLine, ArrowUpRight, Boxes, Clock, Power, RefreshCw } from "lucide-react";
import * as m from "motion/react-m";
import { useI18n } from "../../i18n/i18n-context";
import { PageScaffold } from "../../layout/PageScaffold";
import { Button } from "../../components/base/Button";
import { Skeleton } from "../../components/base/Skeleton";
import { EmptyState } from "../../components/composite/EmptyState";
import { Time } from "../../components/composite/Time";
import { ActionButton } from "../../components/composite/ActionButton";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { SearchInput } from "../../components/composite/SearchInput";
import { NodeScopeBanner } from "../../components/composite/NodeScopeBanner";
import { TabLinks } from "../../components/composite/TabLinks";
import { useHostQuery, queryMatchers, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useNow } from "../../primitive/time";
import { describeCause, useAvailability } from "../../access";
import { AppLink, useCurrentHostId, useNavigation } from "../../routing";
import { EventStatusHint } from "../../events/EventStatusHint";
import { SpotlightCard } from "../../motion";
import { SPRING_SNAPPY } from "../../primitive/motion";
import { KpiTile, MetricIcon } from "../../components/visual";
import { SharedContent, SharedPiece, SharedSurface } from "../../primitive/shared-element";
import { sharedId } from "../../primitive/shared-id";
import { NewServiceButton } from "./CreateService";
import { PhaseOrb, RuntimeChip } from "./labels";
import { usePhaseLabel } from "./use-labels";
import { installedRuntimes } from "../runtimes/public";
import { LIST_POLL_MS, bootEnabled, filterServices, isAutoObserved, openCandidates, isDrifted, phaseColor, phaseCounts, refName, type ServiceSearch } from "./model";
import { PHASES } from "./search";
import { type Phase, type Service } from "./source";

/**
 * /services：紧凑页头 + 吸顶合并工具栏（搜索、运行时/状态筛选与内联计数）+ 高密度服务卡网格。
 */
export function ServicesPage({ search }: { search: ServiceSearch }) {
  const { t } = useI18n();
  const { services: source, runtimes: runtimeSource } = useSources();
  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const phaseLabel = usePhaseLabel();
  const startRuntime = useActionMutation({
    mutationFn: (kind: string) => runtimeSource.start(kind),
    success: (_d, kind) => t("runtimes.started", { runtime: kind }),
    invalidate: [queryMatchers.hostRuntimes],
  });

  const services = useHostQuery((n) => queryKeys.host.services.list(n), (signal) => source.list(signal), { refetchInterval: LIST_POLL_MS });
  const probe = useHostQuery((n) => queryKeys.host.runtimes.list(n), (signal) => runtimeSource.list(signal));

  const all = services.data ?? [];
  const counts = phaseCounts(all);
  const probeMap = probe.data ?? {};
  const runtimes = installedRuntimes(probeMap);
  const stoppedRuntimes = Object.entries(probeMap).filter(([, v]) => v.state === "stopped");
  const shown = filterServices(all, search);

  const runningCount = counts.get("running") ?? 0;
  const stoppedCount = counts.get("stopped") ?? 0;
  const problemCount = (counts.get("failed") ?? 0) + (counts.get("degraded") ?? 0) + (counts.get("unknown") ?? 0);

  const go = (next: ServiceSearch) => void navigate({ to: "/hosts/$hostId/services", params: { hostId }, search: { ...next }, replace: true });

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

  return (
    <PageScaffold
      title={t("module.services")}
      description={t("module.services.desc")}
      eyebrow={t("nav.host.services")}
      regionLabel={t("module.services")}
      tabs={
        <TabLinks
          variant="underline"
          label={t("nav.host.services")}
          tabs={[
            { key: "services", label: t("host.tab.servicesList"), to: "/hosts/$hostId/services", params: { hostId }, current: true },
            { key: "discovery", label: t("host.tab.discovery"), to: "/hosts/$hostId/services/discovery", params: { hostId }, current: false },
          ]}
        />
      }
      meta={<EventStatusHint />}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <NewServiceButton />
          <AdoptEntry />
          <Button
            variant="ghost"
            size="sm"
            icon={<RefreshCw aria-hidden className={clsx("size-3.5", services.isFetching && "animate-spin")} />}
            onClick={services.reload}
          >
            {t("common.refresh")}
          </Button>
        </div>
      }
      toolbar={
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput
              className="min-w-52 flex-1"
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
                      "inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors duration-fast",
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
      }
    >
      <div className="flex flex-col gap-4">
        <NodeScopeBanner />

        {all.length > 0 ? (
          <m.section
            aria-label={t("services.distribution")}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_SNAPPY}
            className="grid grid-cols-2 gap-2.5 narrow:grid-cols-4"
          >
            <KpiTile
              label={t("services.stat.total")}
              value={all.length}
              icon="services"
              iconTinted
              active={!search.phase?.length}
              onClick={() => go({ ...search, phase: undefined })}
            />
            <KpiTile
              label={phaseLabel("running")}
              value={runningCount}
              tone={runningCount > 0 ? "success" : "default"}
              icon="uptime"
              iconTinted
              active={search.phase?.includes("running") ?? false}
              onClick={() => togglePhase("running")}
              meter={{ value: all.length > 0 ? (runningCount / all.length) * 100 : 0, tone: "success" }}
            />
            <KpiTile
              label={phaseLabel("stopped")}
              value={stoppedCount}
              tone="default"
              icon="runtimes"
              iconTinted
              active={search.phase?.includes("stopped") ?? false}
              onClick={() => togglePhase("stopped")}
            />
            <KpiTile
              label={t("services.stat.attention")}
              value={problemCount}
              tone={problemCount > 0 ? "warning" : "default"}
              icon="alerts"
              iconTinted
              meter={problemCount > 0 ? { value: (problemCount / all.length) * 100, tone: "warning" } : undefined}
            />
          </m.section>
        ) : null}

        {stoppedRuntimes.map(([kind, st]) => (
          <div
            key={kind}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-state-warning/40 bg-state-warning-soft/45 px-4 py-2 text-sm"
          >
            <div className="flex items-center gap-2">
              <MetricIcon kind="runtimes" tinted size="xs" />
              <RuntimeChip runtime={kind} />
              <span className="text-fg-secondary">{st.reason || t("runtimes.state.stopped")}</span>
            </div>
            <ActionButton
              op="runtime.start"
              subject={kind}
              variant="primary"
              onRun={() =>
                void startRuntime.run(kind)
              }
            >
              {t("runtimes.start", { runtime: kind })}
            </ActionButton>
          </div>
        ))}

        {services.isPending && all.length === 0 ? (
          <div className="grid grid-cols-1 gap-3 narrow:grid-cols-2 wide:grid-cols-3" role="status" aria-label={t("common.loading")}>
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : services.isError && services.data === undefined ? (
          <ErrorCallout error={services.error} onRetry={services.reload} />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={<Boxes className="size-5" />}
            title={all.length === 0 ? t("services.empty") : t("services.emptyFiltered")}
          />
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
  const hostId = useCurrentHostId();
  const phaseLabel = usePhaseLabel();
  const boot = bootEnabled(s);
  const drift = isDrifted(s);
  const now = useNow();

  return (
    <AppLink to="/hosts/$hostId/services/$name" params={{ hostId, name: s.name }} search={{ ...search }} className="group block outline-none">
      {/* 共享容器：进入详情时整张卡的表面变形为详情页头表面 */}
      <SharedSurface id={sharedId("service", s.name, "surface")} className="h-full rounded-(--card-radius)">
      <SharedContent className="h-full">
      <SpotlightCard className="h-full p-3.5 transition-transform duration-fast group-hover:-translate-y-0.5">
        <span
          aria-hidden
          className="absolute inset-x-4 top-0 h-px opacity-50 transition-opacity group-hover:opacity-100"
          style={{ background: `linear-gradient(90deg, transparent, ${phaseColor(s.phase)}, transparent)` }}
        />
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <SharedPiece id={sharedId("service", s.name, "orb")} className="shrink-0">
              <PhaseOrb phase={s.phase} size="md" />
            </SharedPiece>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <SharedPiece id={sharedId("service", s.name, "title")} className="min-w-0">
                  <span className="truncate font-mono text-sm font-semibold text-fg group-hover:text-accent-fg">{s.name}</span>
                </SharedPiece>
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

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line-subtle pt-2 text-2xs text-fg-tertiary">
          <div className="flex items-center gap-2">
            <RuntimeChip runtime={s.runtime} />
            {boot !== null ? (
              <span className={clsx("inline-flex items-center gap-1", boot ? "text-accent-fg" : "text-fg-tertiary")}>
                <Power aria-hidden className="size-3" />
                {boot ? t("services.boot.on") : t("services.boot.off")}
              </span>
            ) : null}
          </div>
          {s.changedAt > 0 ? (
            <span className="inline-flex items-center gap-1 font-mono text-2xs text-fg-tertiary">
              <Clock aria-hidden className="size-3 opacity-75" />
              <Time ts={s.changedAt} now={now} />
            </span>
          ) : null}
        </div>
      </SpotlightCard>
      </SharedContent>
      </SharedSurface>
    </AppLink>
  );
}

function AdoptEntry() {
  const i18n = useI18n();
  const { t } = i18n;
  const a = useAvailability("service.candidates");
  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const reason = a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined;
  return (
    <Button
      variant="secondary"
      size="sm"
      icon={<ArrowDownToLine aria-hidden className="size-3.5" />}
      unavailableReason={reason}
      onClick={() => void navigate({ to: "/hosts/$hostId/services/adopt", params: { hostId } })}
    >
      {t("services.adopt")}
      {a.state === "available" ? <CandidateCount /> : null}
    </Button>
  );
}

function CandidateCount() {
  const { services: source } = useSources();
  const candidates = useHostQuery((n) => queryKeys.host.services.candidates(n), (signal) => source.candidates(signal));
  const n = openCandidates(candidates.data?.candidates ?? []).length;
  return n ? <span className="ml-0.5 rounded-full bg-accent px-1.5 font-mono text-2xs leading-4 text-fg-on-accent">{n}</span> : null;
}
