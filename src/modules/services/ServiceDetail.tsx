import { useContext, type ReactNode } from "react";
import { clsx } from "clsx";
import { ArrowLeft, ShieldAlert, Unplug } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { BREAKPOINTS, useShortViewport, useViewportWidth } from "../../layout/viewport";
import { Badge } from "../../components/base/Badge";
import { Skeleton } from "../../components/base/Skeleton";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { ListDetailContext } from "../../components/composite/list-detail";
import { TabLinks } from "../../components/composite/TabLinks";
import { dataOf, useResource, usePoll } from "../../primitive/async";
import { AppLink, useCurrentRoute } from "../../routing";
import { AutoBadge, PhaseOrb, PhaseText, RuntimeChip } from "./labels";
import { useOriginLabel } from "./use-labels";
import { LIST_POLL_MS, isAutoObserved, placementText, takeOverSearch, bootEnabled, frontPanels, dockerPort, dockerStarted, phaseColor, readSupport, refName, type ServiceSearch } from "./model";
import { ExtActions } from "./ExtActions";
import { ImageFact } from "./ImageCheck";
import { useAdminVisible } from "../../access";
import { ServiceActions } from "./ServiceActions";
import { servicePanels } from "./ext";
import { ServiceDetailContext } from "./service-detail-context";
import type { Service } from "./source";
import { useServicesSource } from "./services-source-context";
import { useStatsStream } from "./use-streams";
import { useServiceEvents } from "./use-service-events";

/**
 * /services/$name：详情外框。头部（名字、相位与原因、运行时、来源、操作按钮）与标签页固定，标签页内容各自滚动。
 * 读 service.show 并定时重读；资源采样在这里跑，概览的迷你趋势与资源页共用同一份。
 */
export function ServiceDetail({ name, search, children }: { name: string; search: ServiceSearch; children: ReactNode }) {
  const { t } = useI18n();
  const source = useServicesSource();
  const list = useContext(ListDetailContext);
  const detail = useResource((signal) => source.show(name, signal), [source, name]);
  usePoll(detail.reload, LIST_POLL_MS);
  useServiceEvents(detail.reload, name);
  const data = dataOf(detail);
  const info = data?.info;
  const statsSupport = info ? readSupport(info, "stats", t("services.noCaps")) : { ok: false, reason: "" };
  const stats = useStatsStream(source, name, statsSupport.ok);
  const reload = () => {
    detail.reload();
    list?.reload();
  };
  if (detail.status === "loading") {
    return (
      <div className="flex flex-col gap-3 p-6" role="status" aria-label={t("common.loading")}>
        <Skeleton className="h-8 w-60" />
        <Skeleton className="h-5 w-96" />
        <Skeleton className="mt-6 h-64 w-full" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="p-6">
        <BackLink search={search} />
        <ErrorCallout error={detail.status === "error" ? detail.error : null} onRetry={detail.reload} />
      </div>
    );
  }
  return (
    <ServiceDetailContext.Provider value={{ detail: data, reload, stats: { ...stats, support: statsSupport } }}>
      <section aria-label={t("services.detail", { name })} className="flex min-h-0 flex-1 flex-col">
        <DetailHeader service={data.info} search={search} onDone={reload} />
        <DetailTabs service={data.info} search={search} />
        {children}
      </section>
    </ServiceDetailContext.Provider>
  );
}

function BackLink({ search, tight }: { search: ServiceSearch; tight?: boolean }) {
  const { t } = useI18n();
  const single = useViewportWidth() < BREAKPOINTS.inspector;
  if (!single) return null;
  return (
    <AppLink to="/services" search={{ ...search }} className={clsx("inline-flex items-center gap-1.5 rounded-sm text-xs text-fg-tertiary hover:text-fg", tight ? "mb-1.5" : "mb-3")}>
      <ArrowLeft aria-hidden className="size-3.5" />
      {t("services.back")}
    </AppLink>
  );
}

function DetailHeader({ service: s, search, onDone }: { service: Service; search: ServiceSearch; onDone: () => void }) {
  const { t, format } = useI18n();
  const origin = useOriginLabel();
  const color = phaseColor(s.phase);
  const boot = bootEnabled(s);
  const dk = s.docker;
  const kb = s.kube;
  const cp = s.compose;
  const started = dk ? dockerStarted(dk.startedAt) : null;
  const narrow = useViewportWidth() < BREAKPOINTS.narrow;
  const short = useShortViewport();
  const { pathname } = useCurrentRoute();
  // 窄屏进入日志、资源、终端等子页时页头收成一行（名字 + 相位 + 操作带），把高度让给内容；横屏等矮视口一律收起
  const base = "/services/" + encodeURIComponent(s.name);
  const condensed = short || (narrow && pathname !== base && pathname !== base + "/");
  const facts: [string, ReactNode][] = cp
    ? [
        [t("services.fact.project"), cp.project],
        [t("services.fact.members"), cp.members.filter((m) => m.status === "running").length + " / " + cp.members.length],
        [t("services.fact.workingDir"), cp.workingDir || "—"],
        [t("services.fact.configFiles"), cp.configFiles.length ? cp.configFiles.map((f) => f.split("/").pop()).join(", ") : "—"],
      ]
    : kb
    ? [
        [t("services.fact.workload"), kb.kind + " · " + kb.namespace],
        [t("services.fact.replicas"), kb.ready + " / " + kb.replicas],
        [t("services.fact.image"), kb.images.length ? kb.images.join(", ") : "—"],
        [t("services.fact.managedBy"), kb.managedBy || (kb.helm ? "Helm" : "—")],
        [t("services.fact.hpa"), kb.hpa || "—"],
      ]
    : dk
    ? [
        [t("services.fact.image"), <ImageFact key="image" service={s} image={dk.image} />],
        [t("services.fact.restarts"), dk.restartCount],
        [t("services.fact.ports"), dk.ports.length ? dk.ports.map(dockerPort).join(", ") : "—"],
        [t("services.fact.restartPolicy"), dk.restart || "—"],
        [t("services.fact.started"), started ? format.dateTime(started) : "—"],
      ]
    : [
    [t("services.fact.pid"), s.systemd?.mainPid ? s.systemd.mainPid : "—"],
    [t("services.fact.restarts"), s.systemd ? s.systemd.restarts : "—"],
    [t("services.fact.ports"), s.ports.length ? s.ports.join(", ") : "—"],
    [t("services.fact.runAs"), s.runAs || s.systemd?.user || "—"],
    [t("services.fact.boot"), boot === null ? s.systemd?.unitFileState || "—" : boot ? t("services.boot.on") : t("services.boot.off")],
      ];
  return (
    <header className={clsx("relative shrink-0 overflow-hidden border-b border-line-subtle px-4 narrow:px-6", condensed ? "pb-3 pt-2.5" : "pb-3.5 pt-3 narrow:pb-4 narrow:pt-5")}>
      <div aria-hidden className="pointer-events-none absolute inset-0 transition-[background] duration-slow" style={{ background: `radial-gradient(60% 140% at 0% 0%, color-mix(in srgb, ${color} 16%, transparent), transparent 70%), radial-gradient(40% 120% at 100% 0%, var(--material-glow-secondary), transparent 70%)` }} />
      <div className="relative">
        {short ? null : <BackLink search={search} tight={condensed} />}
        <div className={clsx("flex flex-wrap items-start justify-between gap-x-6", condensed ? "gap-y-2.5" : "gap-y-3 narrow:gap-y-4")}>
          <div className="min-w-0 max-w-full">
            {condensed ? null : (
              <div className="mb-2 scroll-strip items-center gap-1.5 narrow:flex-wrap narrow:pr-0 narrow:[mask-image:none]">
                <RuntimeChip runtime={s.runtime} />
                <Badge tone={s.origin === "managed" ? "accent" : "neutral"}>{origin(s.origin)}</Badge>
                {placementText(s) ? <Badge tone="neutral"><span className="font-mono">{placementText(s)}</span></Badge> : null}
                {s.auto ? <AutoBadge pinned={s.pinned} /> : null}
                {s.privileged ? (
                  <Badge tone="warning">
                    <ShieldAlert aria-hidden className="size-3" />
                    {t("services.privileged")}
                  </Badge>
                ) : null}
                {!s.installed ? <Badge tone="info">{t("services.notInstalled")}</Badge> : null}
              </div>
            )}
            <h2 className={clsx("flex items-center gap-3 font-mono text-fg", condensed ? "type-title" : "type-headline")}>
              <PhaseOrb phase={s.phase} size={condensed ? "md" : "lg"} />
              <span className="truncate">{s.name}</span>
              {condensed ? <PhaseText phase={s.phase} className="ml-auto shrink-0 font-sans text-xs font-medium" /> : null}
            </h2>
            {condensed ? null : (
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-secondary">
                <PhaseText phase={s.phase} className="font-medium" />
                {s.systemd ? (
                  <>
                    <span aria-hidden className="text-fg-tertiary">·</span>
                    <span className="font-mono text-xs text-fg-tertiary">{s.systemd.activeState + "/" + s.systemd.subState}</span>
                  </>
                ) : null}
                {s.docker ? (
                  <>
                    <span aria-hidden className="text-fg-tertiary">·</span>
                    <span className="font-mono text-xs text-fg-tertiary">{s.docker.status + (s.docker.health ? " / " + s.docker.health : "")}</span>
                  </>
                ) : null}
                {refName(s.ref) ? (
                  <>
                    <span aria-hidden className="text-fg-tertiary">·</span>
                    <span className="font-mono text-xs text-fg-tertiary">{refName(s.ref)}</span>
                    {s.ref.containerId ? <span className="font-mono text-2xs text-fg-tertiary/70">{s.ref.containerId.slice(0, 12)}</span> : null}
                  </>
                ) : null}
              </p>
            )}
            {s.reason && s.capabilities ? <p className="mt-1 text-xs text-state-warning">{s.reason}</p> : null}
            {isAutoObserved(s) && !condensed ? <TakeOver service={s} /> : null}
          </div>
          {narrow || short ? (
            /* 窄屏与矮视口：生命周期与容器操作并成一条可横向滑动的按钮带，不再折成参差的多行 */
            <div className="-mx-4 w-[calc(100%+2rem)] scroll-strip items-center gap-3 px-4 narrow:-mx-6 narrow:w-[calc(100%+3rem)] narrow:px-6">
              <ServiceActions service={s} onDone={onDone} strip />
              <ExtActions service={s} onDone={onDone} strip />
            </div>
          ) : (
            <div className="flex flex-col gap-2 sm:items-end">
              <ServiceActions service={s} onDone={onDone} />
              <ExtActions service={s} onDone={onDone} />
            </div>
          )}
        </div>
        {!s.capabilities ? (
          <div role="status" className="mt-4 flex items-start gap-2 rounded-md border border-state-warning/40 bg-state-warning-soft px-3 py-2 text-sm text-state-warning">
            <Unplug aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              {t("services.unreachable")}
              {s.reason ? <span className="ml-1 font-mono text-xs">{s.reason}</span> : null}
            </span>
          </div>
        ) : null}
        {condensed ? null : (
          /* 关键事实：宽屏是一排键值；窄屏是一条可横向滑动的事实胶囊 */
          <dl className="-mx-4 mt-3 scroll-strip gap-2 px-4 narrow:mx-0 narrow:mt-4 narrow:flex-wrap narrow:gap-x-8 narrow:gap-y-2 narrow:px-0 narrow:[mask-image:none]">
            {facts.map(([k, v]) => (
              <div key={k} className="flex max-w-[16rem] flex-col rounded-md border border-line-subtle bg-inset/60 px-3 py-1.5 narrow:max-w-none narrow:border-0 narrow:bg-transparent narrow:p-0">
                <dt className="type-overline whitespace-nowrap">{k}</dt>
                <dd className="truncate font-mono text-sm text-fg narrow:whitespace-normal">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </header>
  );
}

/** 自动发现登记的服务：只观察、会被回收；有收养权限时给接管入口（用它的名字重新收养，转为收养并固定） */
function TakeOver({ service: s }: { service: Service }) {
  const { t } = useI18n();
  const can = useAdminVisible("service.adopt", s.name);
  return (
    <p className="mt-2 flex max-w-prose flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-tertiary">
      <span>{t("services.auto.hint")}</span>
      {can ? (
        <AppLink to="/services/adopt" search={takeOverSearch(s)} className="font-medium text-accent-fg hover:underline">
          {t("services.auto.takeOver")}
        </AppLink>
      ) : null}
    </p>
  );
}

function DetailTabs({ service: s, search }: { service: Service; search: ServiceSearch }) {
  const { t } = useI18n();
  const { pathname } = useCurrentRoute();
  const base = "/services/" + encodeURIComponent(s.name);
  const params = { name: s.name };
  // 容器终端是管理员专属的高危入口：策略不允许时标签整个不出现
  const panels = servicePanels(s);
  const terminal = panels.find((p) => p.kind === "terminal");
  const terminalVisible = useAdminVisible(terminal?.readOp ?? "service.show", s.name);
  const tabs = [
    { key: "overview", label: t("services.tab.overview"), to: "/services/$name" as const, params, search: { ...search }, current: pathname === base || pathname === base + "/" },
    { key: "logs", label: t("services.tab.logs"), to: "/services/$name/logs" as const, params, search: { ...search }, current: pathname === base + "/logs" },
    { key: "metrics", label: t("services.tab.metrics"), to: "/services/$name/metrics" as const, params, search: { ...search }, current: pathname === base + "/metrics" },
    ...[
      ...frontPanels(s).map((id) => ({ id, label: t(("services.tab." + id) as MessageKey) })),
      ...panels.filter((p) => p.kind !== "terminal" || terminalVisible).map((p) => ({ id: p.id, label: t(p.title as MessageKey) })),
    ].map(({ id, label }) => ({
      key: id,
      label,
      to: "/services/$name/x/$panel" as const,
      params: { name: s.name, panel: id },
      search: { ...search },
      current: pathname === base + "/x/" + id,
    })),
  ];
  return (
    <div className="shrink-0 border-b border-line-subtle px-4 py-2 narrow:px-6">
      <TabLinks label={t("services.tabs")} tabs={tabs} />
    </div>
  );
}
