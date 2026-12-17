import { ArrowDownToLine, ArrowRight, Boxes, Play, ScanSearch, TriangleAlert } from "lucide-react";
import { Badge } from "../../components/base/Badge";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { Skeleton } from "../../components/base/Skeleton";
import type { LiveResource } from "../../primitive/async";
import { dataOf, useResource } from "../../primitive/async";
import { useAvailability } from "../../access";
import { AppLink } from "../../routing";
import { PhaseOrb, RuntimeChip } from "./labels";
import { usePhaseLabel } from "./use-labels";
import { phaseColor, phaseCounts, ringArcs, type ServiceSearch } from "./model";
import { installedRuntimes, runtimeTone } from "../runtimes/model";
import { useRuntimesSource } from "../runtimes/runtimes-source-context";
import { PHASES, type Service } from "./source";
import { useServicesSource } from "./services-source-context";

/** 没选中服务时的右栏：相位环、要处理的服务、运行时分布、可收养的 unit。数据都来自 service.list（与左栏同一份）。 */
export function FleetSummary({ services, search }: { services: LiveResource<readonly Service[]>; search: ServiceSearch }) {
  const { t } = useI18n();
  const all = dataOf(services) ?? [];
  const attention = all.filter((s) => s.phase === "failed" || s.phase === "degraded" || s.phase === "unknown");
  return (
    <ScrollRegion label={t("services.fleet")} restorationId="services.fleet">
      <div className="glow-hero noise contour relative min-h-full">
        <div className="relative mx-auto flex w-full max-w-4xl flex-col gap-6 px-8 pb-12 pt-10">
          <header>
            <p className="type-overline mb-2">{t("services.fleet.eyebrow")}</p>
            <h2 className="type-display text-fg">{t("services.fleet.title")}</h2>
            <p className="mt-2 max-w-xl text-md text-fg-secondary">{t("services.fleet.desc")}</p>
            <div className="trail-line mt-5 w-56 animate-trail-draw" />
          </header>
          {services.status === "loading" ? (
            <Skeleton className="h-56 w-full" />
          ) : (
            <div className="grid grid-cols-1 gap-4 wide:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
              <PhaseRing services={all} />
              <div className="flex flex-col gap-4">
                <section aria-label={t("services.attention")} className="material-glass rounded-lg p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-medium text-fg-secondary">
                    <TriangleAlert aria-hidden className="size-4 text-state-warning" />
                    {t("services.attention")}
                  </h3>
                  {attention.length === 0 ? (
                    <p className="text-sm text-fg-tertiary">{all.length ? t("services.attention.none") : t("services.empty")}</p>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {attention.slice(0, 6).map((s) => (
                        <li key={s.name}>
                          <AppLink to="/services/$name" params={{ name: s.name }} search={{ ...search }} className="group flex items-start gap-3 rounded-md px-2 py-1.5 hover:bg-hover">
                            <span className="mt-1.5">
                              <PhaseOrb phase={s.phase} size="sm" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-mono text-sm text-fg">{s.name}</span>
                              <span className="block truncate text-xs text-fg-tertiary">{s.reason || s.systemd?.subState || s.phase}</span>
                            </span>
                            <ArrowRight aria-hidden className="mt-1 size-3.5 text-fg-tertiary opacity-0 transition-opacity group-hover:opacity-100" />
                          </AppLink>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
                <RuntimeSection services={all} />
                <DiscoveryCard />
            <AdoptCard />
              </div>
            </div>
          )}
        </div>
      </div>
    </ScrollRegion>
  );
}

/** 相位环：每个相位一段弧，中间是总数和运行中的数量 */
function PhaseRing({ services }: { services: readonly Service[] }) {
  const { t } = useI18n();
  const label = usePhaseLabel();
  const counts = phaseCounts(services);
  const total = services.length;
  const running = counts.get("running") ?? 0;
  const R = 52;
  const C = 2 * Math.PI * R;
  const gap = total > 1 ? 3 : 0;
  const arcs = ringArcs(counts, total, C, gap);
  return (
    <section aria-label={t("services.distribution")} className="material-glass flex flex-col items-center gap-5 rounded-lg p-6 compact:flex-row compact:items-center">
      <div className="relative size-44 shrink-0">
        <svg viewBox="0 0 128 128" className="size-full -rotate-90" aria-hidden>
          <circle cx="64" cy="64" r={R} fill="none" stroke="var(--color-border-subtle)" strokeWidth="10" />
          {arcs.map((a) => (
            <circle
              key={a.phase}
              cx="64"
              cy="64"
              r={R}
              fill="none"
              stroke={phaseColor(a.phase)}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${a.len} ${C - a.len}`}
              strokeDashoffset={-a.at}
              style={{ filter: `drop-shadow(0 0 6px color-mix(in srgb, ${phaseColor(a.phase)} 55%, transparent))` }}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="type-metric text-4xl text-fg">{total}</span>
          <span className="text-xs text-fg-tertiary">{t("services.fleet.total")}</span>
        </div>
      </div>
      <div className="flex w-full min-w-0 flex-col gap-3">
        <p className="text-sm text-fg-secondary">{t("services.fleet.running", { n: running, total })}</p>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
          {PHASES.filter((p) => counts.has(p)).map((p) => (
            <li key={p} className="flex items-center gap-2 text-sm">
              <PhaseOrb phase={p} size="sm" />
              <span className="text-fg-secondary">{label(p)}</span>
              <span className="ml-auto font-mono text-xs text-fg-tertiary">{counts.get(p)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** 发现与行为：有权限才显示入口卡 */
function DiscoveryCard() {
  const { t } = useI18n();
  const a = useAvailability("service.discovery.items");
  if (a.state !== "available") return null;
  return (
    <AppLink to="/services/discovery" className="group relative overflow-hidden rounded-lg border border-line-subtle bg-surface p-4 transition-[border-color,transform] duration-normal hover:-translate-y-px hover:border-accent">
      <span className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-md bg-inset text-accent-fg shadow-[0_0_18px_var(--color-accent-glow)]">
          <ScanSearch aria-hidden className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-fg">{t("services.discovery.card")}</span>
          <span className="block text-xs text-fg-secondary">{t("services.discovery.cardHint")}</span>
        </span>
        <ArrowRight aria-hidden className="size-4 text-accent-fg transition-transform duration-fast group-hover:translate-x-0.5" />
      </span>
    </AppLink>
  );
}

/** 可收养：有权限才读候选数；没有权限时不显示这张卡（入口按钮在列表头部，写着原因） */
function AdoptCard() {
  const a = useAvailability("service.candidates");
  return a.state === "available" ? <AdoptCardBody /> : null;
}

function AdoptCardBody() {
  const { t } = useI18n();
  const source = useServicesSource();
  const candidates = useResource((signal) => source.candidates(signal), [source]);
  const list = dataOf(candidates) ?? [];
  const open = list.filter((c) => !c.blocked);
  const count = (source: string) => open.filter((c) => c.source === source).length;
  return (
    <AppLink to="/services/adopt" className="group relative overflow-hidden rounded-lg border border-line-subtle bg-accent-soft p-4 transition-[border-color,transform] duration-normal hover:-translate-y-px hover:border-accent">
      <span className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-md bg-accent text-fg-on-accent shadow-[0_0_18px_var(--color-accent-glow)]">
          <ArrowDownToLine aria-hidden className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-fg">{t("services.adopt.card", { n: open.length })}</span>
          <span className="block text-xs text-fg-secondary">{t("services.adopt.cardHint")}</span>
          {open.length ? <span className="mt-1 block font-mono text-2xs text-fg-tertiary">{t("services.adopt.split", { units: count("unit"), containers: count("container"), processes: count("process") })}</span> : null}
        </span>
        <ArrowRight aria-hidden className="size-4 text-accent-fg transition-transform duration-fast group-hover:translate-x-0.5" />
      </span>
    </AppLink>
  );
}

/**
 * 运行时：runtime.list 每次现探测。没装的（not_installed）整类不出现；
 * 停着的引擎给管理员一个启动按钮（runtime.start），连不上的写出原因。
 */
function RuntimeSection({ services }: { services: readonly Service[] }) {
  const { t } = useI18n();
  const runtimes = useRuntimesSource();
  const run = useRunAction();
  const probe = useResource((signal) => runtimes.list(signal), [runtimes]);
  const status = dataOf(probe);
  if (!status) return probe.status === "loading" ? <Skeleton className="h-28 w-full" /> : null;
  const kinds = installedRuntimes(status);
  if (!kinds.length) return null;
  return (
    <section aria-label={t("services.runtimes")} className="material-glass rounded-lg p-4">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-medium text-fg-secondary">
        <Boxes aria-hidden className="size-4 text-accent-fg" />
        {t("services.runtimes")}
      </h3>
      <ul className="grid grid-cols-1 gap-2 wide:grid-cols-2">
        {kinds.map((k) => {
          const st = status[k];
          if (!st) return null;
          const n = services.filter((s) => s.runtime === k).length;
          return (
            <li key={k} className="flex min-w-0 flex-col gap-2 rounded-md border border-line-subtle bg-inset/60 px-3 py-2.5">
              <span className="flex items-center gap-2">
                <AppLink to="/runtimes/$kind" params={{ kind: k }} className="rounded-sm hover:opacity-80" aria-label={t("services.runtimes.open", { runtime: k })}>
                  <RuntimeChip runtime={k} />
                </AppLink>
                {st.flavor && st.flavor !== k ? <Badge tone="info">{st.flavor}</Badge> : null}
                <Badge tone={runtimeTone(st.state)} dot>{["ready", "stopped", "unreachable"].includes(st.state) ? t(("runtimes.state." + st.state) as MessageKey) : st.state}</Badge>
                {st.version ? <span className="font-mono text-2xs text-fg-tertiary">v{st.version}</span> : null}
                <span className="ml-auto text-xs text-fg-tertiary">{t("services.runtimes.count", { n })}</span>
              </span>
              {st.endpoint ? <span className="truncate font-mono text-2xs text-fg-tertiary">{st.endpoint}</span> : null}
              {st.reason && st.state !== "ready" ? <span className="text-xs text-state-warning">{st.reason}</span> : null}
              {st.state === "stopped" ? (
                <span>
                  <ActionButton op="runtime.start" subject={k} icon={<Play aria-hidden className="size-3.5" />} onRun={() => void run(() => runtimes.start(k), t("runtimes.started", { runtime: k })).then((ok) => ok && probe.reload())}>
                    {t("runtimes.start", { runtime: k })}
                  </ActionButton>
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
