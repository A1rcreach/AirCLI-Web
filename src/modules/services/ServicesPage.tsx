import type { ReactNode } from "react";
import { clsx } from "clsx";
import { ArrowDownToLine, Power, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { SplitView } from "../../layout/SplitView";
import { BREAKPOINTS, useViewportWidth } from "../../layout/viewport";
import { Button } from "../../components/base/Button";
import { Skeleton } from "../../components/base/Skeleton";
import { Tooltip } from "../../components/base/Tooltip";
import { Time } from "../../components/composite/Time";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { ListDetailContext } from "../../components/composite/list-detail";
import { SearchInput } from "../../components/composite/SearchInput";
import { dataOf, useResource, usePoll, type LiveResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { describeCause, useAvailability } from "../../access";
import { AppLink, useIsActive, useNavigation } from "../../routing";
import { useSetSetting, useSettingValue } from "../../settings";
import { EventStatusHint } from "../../events";
import { NewServiceButton } from "./CreateService";
import { useServiceEvents } from "./use-service-events";
import { FleetSummary } from "./FleetSummary";
import { PhaseOrb, RuntimeChip } from "./labels";
import { usePhaseLabel } from "./use-labels";
import { installedRuntimes } from "../runtimes/model";
import { useRuntimesSource } from "../runtimes/runtimes-source-context";
import { LIST_POLL_MS, bootEnabled, filterServices, isAutoObserved, openCandidates, isDrifted, phaseColor, phaseCounts, refName, type ServiceSearch } from "./model";
import { PHASES, type Phase, type Service } from "./source";
import { useServicesSource } from "./services-source-context";

const WIDTH = { min: 280, max: 640, step: 20, fallback: 360 };

/**
 * /services：左栏服务列表、右栏详情（子路由），外框不滚动，两栏各自滚动，中间分隔条拖动调宽（存 service.list_width）。
 * 宽度不到 1280 时只显示一栏：没选中显示列表，选中了显示详情（详情头部有返回）。
 * 没选中时右栏是全局概况；收养向导是子路由 /services/adopt 的对话框。
 */
export function ServicesPage({ search, selected, detail }: { search: ServiceSearch; selected: string | null; detail: ReactNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useServicesSource();
  const services = useResource((signal) => source.list(signal), [source]);
  usePoll(services.reload, LIST_POLL_MS);
  useServiceEvents(services.reload);
  const width = useSettingValue<number>("service.list_width", WIDTH.fallback);
  const setSetting = useSetSetting();
  const single = useViewportWidth() < BREAKPOINTS.inspector;
  /** 发现页是主机级全幅工作台，不跟列表并排；收养/新建仍是叠在概况上的对话框。 */
  const discovery = useIsActive("/services/discovery");
  const end = selected || discovery ? detail : (
    <>
      <FleetSummary services={services} search={search} />
      {detail}
    </>
  );
  const only = discovery ? "end" : single ? (selected ? "end" : "start") : undefined;
  return (
    <ListDetailContext.Provider value={{ reload: services.reload, setSelected: () => undefined }}>
      <SplitView
        label={t("services.resize")}
        width={width}
        min={WIDTH.min}
        max={WIDTH.max}
        step={WIDTH.step}
        onResize={(w) => void setSetting("service.list_width", w)}
        only={only}
        start={
          <>
            <ServiceListPane services={services} search={search} selected={selected} />
            {single && !selected && !discovery ? detail : null}
          </>
        }
        end={end}
      />
    </ListDetailContext.Provider>
  );
}

function ServiceListPane({ services, search, selected }: { services: LiveResource<readonly Service[]>; search: ServiceSearch; selected: string | null }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { navigate } = useNavigation();
  const phaseLabel = usePhaseLabel();
  const go = (next: ServiceSearch) => void navigate({ to: selected ? "/services/$name" : "/services", params: selected ? { name: selected } : undefined, search: { ...next }, replace: true });
  const all = dataOf(services) ?? [];
  const counts = phaseCounts(all);
  const runtimeSource = useRuntimesSource();
  const probe = useResource((signal) => runtimeSource.list(signal), [runtimeSource]);
  const runtimes = installedRuntimes(dataOf(probe) ?? {});
  const shown = filterServices(all, search);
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
  const title = t("module.services");
  return (
    <section aria-label={t("services.list")} className="flex min-h-0 flex-1 flex-col">
      <header className="relative shrink-0 overflow-hidden border-b border-line-subtle px-4 pb-3 pt-5">
        <div aria-hidden className="glow-hero pointer-events-none absolute inset-0 opacity-70" />
        <div className="relative flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="type-overline mb-1">{t("nav.group.operate")}</p>
            <h1 className="type-headline flex items-baseline gap-2 text-fg">
              {title}
              {dataOf(services) ? <span className="font-mono text-sm font-normal text-fg-tertiary">{all.length}</span> : null}
            </h1>
            <EventStatusHint />
          </div>
          <div className="flex items-center gap-1">
            <NewServiceButton />
            <AdoptEntry />
            <Tooltip content={t("common.refresh")}>
              <Button variant="ghost" size="sm" aria-label={t("common.refresh")} icon={<RefreshCw aria-hidden className={clsx("size-3.5", services.status === "loading" && "animate-spin")} />} onClick={services.reload} />
            </Tooltip>
          </div>
        </div>
        {all.length ? <PhaseBar services={all} /> : null}
        <SearchInput className="relative mt-3" label={t("services.search")} clearLabel={t("services.search.clear")} placeholder={t("services.search.placeholder")} value={search.q ?? ""} onChange={(q) => go({ ...search, q: q || undefined })} />
        {counts.size > 1 || search.phase?.length ? (
          <div role="group" aria-label={t("services.filter.phase")} className="relative mt-2.5 flex flex-wrap gap-1.5">
            {PHASES.filter((p) => counts.has(p) || search.phase?.includes(p)).map((p) => {
              const on = search.phase?.includes(p) ?? false;
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={on}
                  onClick={() => togglePhase(p)}
                  className={clsx(
                    "inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-xs transition-colors duration-fast",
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
        {runtimes.length > 1 ? (
          <div role="group" aria-label={t("services.filter.runtime")} className="relative mt-2 flex flex-wrap gap-1.5">
            {runtimes.map((r) => (
              <button key={r} type="button" aria-pressed={search.runtime?.includes(r) ?? false} onClick={() => toggleRuntime(r)} className={clsx("rounded-full font-mono text-2xs", search.runtime?.includes(r) ? "ring-1 ring-accent" : "opacity-80 hover:opacity-100")}>
                <RuntimeChip runtime={r} />
              </button>
            ))}
          </div>
        ) : null}
      </header>
      <ScrollRegion label={t("services.rows")} restorationId="services.list">
        {services.status === "loading" ? (
          <div className="flex flex-col gap-2 p-3" role="status" aria-label={t("common.loading")}>
            {Array.from({ length: 7 }, (_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : services.status === "error" && !dataOf(services) ? (
          <div className="p-4">
            <ErrorCallout error={services.error} onRetry={services.reload} />
          </div>
        ) : shown.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-fg-tertiary">{all.length === 0 ? t("services.empty") : t("services.emptyFiltered")}</p>
        ) : (
          <ul className="flex flex-col gap-0.5 p-2">
            {shown.map((s, i) => (
              <li key={s.name} className="animate-rise-in" style={{ animationDelay: Math.min(i, 12) * 18 + "ms" }}>
                <ServiceRow service={s} search={search} current={s.name === selected} />
              </li>
            ))}
          </ul>
        )}
      </ScrollRegion>
    </section>
  );
}

/** 一行：相位圆点、名字、运行时；第二行是 unit、相位文字、开机启动与偏离期望 */
function ServiceRow({ service: s, search, current }: { service: Service; search: ServiceSearch; current: boolean }) {
  const i18n = useI18n();
  const { t } = i18n;
  const phaseLabel = usePhaseLabel();
  const boot = bootEnabled(s);
  const drift = isDrifted(s);
  const now = useNow();
  return (
    <AppLink
      to="/services/$name"
      params={{ name: s.name }}
      search={{ ...search }}
      aria-current={current ? "page" : undefined}
      className={clsx(
        "group relative flex items-center gap-3 rounded-md px-3 py-2.5 outline-none transition-[background-color,box-shadow] duration-fast",
        current ? "bg-selected shadow-[inset_0_0_0_1px_var(--color-border-default)]" : "hover:bg-hover focus-visible:bg-hover",
      )}
    >
      {current ? <span aria-hidden className="absolute inset-y-2 left-0 w-0.5 rounded-full" style={{ background: phaseColor(s.phase), boxShadow: `0 0 8px ${phaseColor(s.phase)}` }} /> : null}
      <PhaseOrb phase={s.phase} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="truncate font-mono text-sm font-medium text-fg">{s.name}</span>
          {drift ? <span className="shrink-0 rounded-full bg-state-warning-soft px-1.5 text-2xs text-state-warning">{t("services.drift")}</span> : null}
          {isAutoObserved(s) ? <span className="shrink-0 rounded-full bg-state-info-soft px-1.5 text-2xs text-state-info" title={t("services.auto.hint")}>{t("services.auto")}</span> : null}
        </span>
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-fg-tertiary">
          <span className="shrink-0">{phaseLabel(s.phase)}</span>
          {refName(s.ref) ? (
            <>
              <span aria-hidden>·</span>
              <span className="truncate font-mono text-2xs">{s.docker ? s.docker.image : s.kube ? refName(s.ref) + " · " + s.kube.ready + "/" + s.kube.replicas : refName(s.ref)}</span>
            </>
          ) : null}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <RuntimeChip runtime={s.runtime} />
        {s.changedAt > 0 ? (
          <span className="text-2xs text-fg-tertiary">
            <span className="sr-only">{t("services.changedAt")} </span>
            <Time ts={s.changedAt} now={now} />
          </span>
        ) : null}
        {boot === null ? null : (
          <span className={clsx("inline-flex items-center gap-1 text-2xs", boot ? "text-accent-fg" : "text-fg-tertiary")} title={boot ? t("services.boot.on") : t("services.boot.off")}>
            <Power aria-hidden className="size-3" />
            <span className="sr-only">{boot ? t("services.boot.on") : t("services.boot.off")}</span>
          </span>
        )}
      </span>
    </AppLink>
  );
}

/** 相位分布条：每段宽度按数量，颜色是相位色；点哪段就只看那个相位 */
function PhaseBar({ services }: { services: readonly Service[] }) {
  const i18n = useI18n();
  const { t } = i18n;
  const label = usePhaseLabel();
  const counts = phaseCounts(services);
  const total = services.length;
  return (
    <div className="relative mt-4" aria-label={t("services.distribution")} role="img">
      <div className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-inset">
        {PHASES.filter((p) => counts.has(p)).map((p) => (
          <span key={p} title={label(p) + " " + (counts.get(p) ?? 0)} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: ((counts.get(p) ?? 0) / total) * 100 + "%", background: phaseColor(p), boxShadow: `0 0 8px color-mix(in srgb, ${phaseColor(p)} 50%, transparent)` }} />
        ))}
      </div>
    </div>
  );
}

/** 收养入口：候选数做角标；没有 service.candidates 权限时按钮仍在，原因写在提示里 */
function AdoptEntry() {
  const i18n = useI18n();
  const { t } = i18n;
  const a = useAvailability("service.candidates");
  const { navigate } = useNavigation();
  const reason = a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined;
  return (
    <Button variant="secondary" size="sm" icon={<ArrowDownToLine aria-hidden className="size-3.5" />} unavailableReason={reason} onClick={() => void navigate({ to: "/services/adopt" })}>
      {t("services.adopt")}
      {a.state === "available" ? <CandidateCount /> : null}
    </Button>
  );
}

function CandidateCount() {
  const source = useServicesSource();
  const candidates = useResource((signal) => source.candidates(signal), [source]);
  const n = openCandidates(dataOf(candidates)?.candidates ?? []).length;
  return n ? <span className="ml-0.5 rounded-full bg-accent px-1.5 font-mono text-2xs leading-4 text-fg-on-accent">{n}</span> : null;
}
