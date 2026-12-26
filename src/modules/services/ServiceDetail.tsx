import { useContext, type ReactNode } from "react";
import { clsx } from "clsx";
import { ArrowLeft, ShieldAlert, Unplug } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { BREAKPOINTS } from "../../primitive/viewport";
import { useShortViewport, useViewportWidth } from "../../runtime/viewport";
import { Badge } from "../../components/base/Badge";
import { KpiGridSkeleton, ListSkeleton } from "../../components/base/Skeleton";
import { ErrorCallout } from "../../domain-ui/composite/ErrorCallout";
import { HostCapabilityNotice } from "../../components/composite/HostCapabilityNotice";
import { ListDetailContext } from "../../components/composite/list-detail";
import { TabLinks } from "../../domain-ui/composite/TabLinks";
import { useHostQuery, queryKeys } from "../../api";
import { useSources } from "../../ports";
import { useTargetHostCapability } from "../../ports";
import { AppLink, useCurrentHostId, useCurrentRoute } from "../../navigation";
import { AutoBadge, PhaseOrb, PhaseText, RuntimeChip } from "./labels";
import { SharedPiece, SharedSurface } from "../../runtime/shared-element";
import { SpatialPushPullStage } from "../../runtime/motion";
import { sharedId } from "../../primitive/shared-id";
import { useOriginLabel } from "./use-labels";
import { LIST_POLL_MS, isAutoObserved, placementText, takeOverSearch, bootEnabled, frontPanels, dockerPort, dockerStarted, phaseColor, readSupport, refName, type ServiceSearch } from "./model";
import { ImageFact } from "./ImageCheck";
import { useAdminVisible } from "../../access";
import { ServiceActions } from "./ServiceActions";
import { servicePanels } from "./ext";
import { ServiceDetailContext } from "./service-detail-context";
import type { Service } from "./source";
import { useStatsStream } from "./use-streams";
import { unixSeconds } from "../../primitive/time";

/**
 * /services/$name：详情外框。头部（名字、相位与原因、运行时、来源、操作按钮）与标签页固定，标签页内容各自滚动。
 * 读 service.show 并定时重读；资源采样在这里跑，概览的迷你趋势与资源页共用同一份。
 */
export function ServiceDetail({ name, search, children }: { name: string; search: ServiceSearch; children: ReactNode }) {
  const { t } = useI18n();
  const { services: source } = useSources();
  const list = useContext(ListDetailContext);
  const detail = useHostQuery((n) => queryKeys.host.services.detail(n, name), (signal) => source.show(name, signal), { refetchInterval: LIST_POLL_MS });
  const data = detail.data;
  const info = data?.info;
  const statsSupport = info ? readSupport(info, "stats") : { ok: false, reason: { key: "" } };
  const stats = useStatsStream(source, name, statsSupport.ok);
  const reload = () => {
    detail.reload();
    list?.reload();
  };
  if (detail.isPending) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {/* 详情尚未返回时先用路由参数里的名字接住列表卡的共享身份，卡片 → 页头的变形不必等数据 */}
        <header className="relative isolate shrink-0 overflow-hidden border-b border-line-subtle px-4 pb-3.5 pt-3 narrow:px-6 narrow:pb-4 narrow:pt-5">
          <SharedSurface
            aria-hidden
            id={sharedId("service", name, "surface")}
            data-shared-dest="" className="pointer-events-none absolute inset-0 -z-10 rounded-none bg-(--card-bg)"
          />
          <BackLink search={search} />
          <h2 className="type-headline flex items-center gap-3 font-mono text-fg">
            <SharedPiece id={sharedId("service", name, "title")} className="min-w-0">
              <span className="truncate">{name}</span>
            </SharedPiece>
          </h2>
        </header>
        <div className="flex flex-1 flex-col gap-5 p-4 narrow:p-6">
          <KpiGridSkeleton count={3} columns={3} label={t("common.loading")} />
          <ListSkeleton rows={5} />
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="p-6">
        <BackLink search={search} />
        <ErrorCallout error={detail.isError ? detail.error : null} onRetry={detail.reload} />
      </div>
    );
  }
  return (
    <ServiceDetailContext.Provider value={{ detail: data, reload, stats: { ...stats, support: statsSupport } }}>
      <section aria-label={t("services.detail", { name })} className="flex min-h-0 flex-1 flex-col">
        <DetailHeader service={data.info} search={search} />
        <DetailWorkbench service={data.info} search={search}>
          {children}
        </DetailWorkbench>
      </section>
    </ServiceDetailContext.Provider>
  );
}

function BackLink({ search, tight }: { search: ServiceSearch; tight?: boolean }) {
  const { t } = useI18n();
  const hostId = useCurrentHostId();
  return (
    <AppLink to="/hosts/$hostId/services" params={{ hostId }} search={{ ...search }} className={clsx("inline-flex items-center gap-1.5 rounded-sm text-xs text-fg-tertiary transition-colors hover:text-fg", tight ? "mb-1.5" : "mb-3")}>
      <ArrowLeft aria-hidden className="size-3.5" />
      {t("services.back")}
    </AppLink>
  );
}

function DetailHeader({ service: s, search }: { service: Service; search: ServiceSearch }) {
  const { t, format, text } = useI18n();
  const hostCap = useTargetHostCapability(s.runtime);
  const origin = useOriginLabel();
  const color = phaseColor(s.phase);
  const boot = bootEnabled(s);
  const dk = s.docker;
  const cp = s.compose;
  const started = dk ? dockerStarted(dk.startedAt) : null;
  const narrow = useViewportWidth() < BREAKPOINTS.narrow;
  const short = useShortViewport();
  const { pathname } = useCurrentRoute();
  // 窄屏进入日志、资源、终端等子页时页头收成一行（名字 + 相位 + 操作带），把高度让给内容；横屏等矮视口一律收起
  const serviceSuffix = "/services/" + encodeURIComponent(s.name);
  const isServiceOverview = pathname.endsWith(serviceSuffix) || pathname.endsWith(serviceSuffix + "/");
  const condensed = short || (narrow && !isServiceOverview);
  const livePorts = s.listeningPorts;
  const headerPorts = livePorts.length ? (
    <span className="inline-flex flex-wrap items-center gap-1" data-testid="service-listening-ports">
      {livePorts.map((p) => (
        <Badge key={p} tone="success" dot mono>
          {p}
        </Badge>
      ))}
    </span>
  ) : dk?.ports.length ? (
    dk.ports.map(dockerPort).join(", ")
  ) : s.ports.length ? (
    <span className="text-fg-tertiary">{s.ports.join(", ")}</span>
  ) : (
    "—"
  );
  const facts: [string, ReactNode][] = cp
    ? [
        [t("services.fact.project"), cp.project],
        [t("services.fact.members"), cp.members.filter((m) => m.status === "running").length + " / " + cp.members.length],
        ...(livePorts.length ? [[t("services.fact.listeningPorts"), headerPorts] as [string, ReactNode]] : []),
        [t("services.fact.workingDir"), cp.workingDir || "—"],
        [t("services.fact.configFiles"), cp.configFiles.length ? cp.configFiles.map((f) => f.split("/").pop()).join(", ") : "—"],
      ]
    : dk
    ? [
        [t("services.fact.image"), <ImageFact key="image" service={s} image={dk.image} />],
        [t("services.fact.restarts"), dk.restartCount],
        [livePorts.length ? t("services.fact.listeningPorts") : t("services.fact.ports"), headerPorts],
        [t("services.fact.restartPolicy"), dk.restart || "—"],
        [t("services.fact.started"), started ? format.dateTime(unixSeconds(started)) : "—"],
      ]
    : [
    [t("services.fact.pid"), s.systemd?.mainPid ? s.systemd.mainPid : "—"],
    [t("services.fact.restarts"), s.systemd ? s.systemd.restarts : "—"],
    [livePorts.length ? t("services.fact.listeningPorts") : t("services.fact.ports"), headerPorts],
    [t("services.fact.runAs"), s.runAs || s.systemd?.user || "—"],
    [t("services.fact.boot"), boot === null ? s.systemd?.unitFileState || "—" : boot ? t("services.boot.on") : t("services.boot.off")],
      ];
  return (
    <header className={clsx("relative isolate shrink-0 overflow-hidden border-b border-line-subtle px-4 narrow:px-6", condensed ? "pb-3 pt-2.5" : "pb-3.5 pt-3 narrow:pb-4 narrow:pt-5")}>
      {/* 共享容器：列表卡表面变形到这里，落位后透明，只留下页头自身的氛围光 */}
      <SharedSurface
        aria-hidden
        id={sharedId("service", s.name, "surface")}
        data-shared-dest="" className="pointer-events-none absolute inset-0 -z-10 rounded-none bg-(--card-bg)"
      />
      <div aria-hidden data-head-glow="" className="pointer-events-none absolute inset-0 transition-[background] duration-slow" style={{ background: `radial-gradient(60% 140% at 0% 0%, color-mix(in srgb, ${color} 16%, transparent), transparent 70%), radial-gradient(40% 120% at 100% 0%, var(--material-glow-secondary), transparent 70%)` }} />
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
              <SharedPiece id={sharedId("service", s.name, "orb")} className="shrink-0">
                <PhaseOrb phase={s.phase} size={condensed ? "md" : "lg"} />
              </SharedPiece>
              <SharedPiece id={sharedId("service", s.name, "title")} className="min-w-0">
                <span className="truncate">{s.name}</span>
              </SharedPiece>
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
            {s.reason.key && s.capabilities ? <p className="mt-1 text-xs text-state-warning">{text(s.reason)}</p> : null}
            {isAutoObserved(s) && !condensed ? <TakeOver service={s} /> : null}
          </div>
          <div className="flex shrink-0 items-center sm:justify-end">
            <ServiceActions service={s} />
          </div>
        </div>
        <HostCapabilityNotice message={hostCap.hint} tone="stale" className="mt-3" />
        {!s.capabilities ? (
          <div role="status" className="mt-4 flex items-start gap-2 rounded-md border border-state-warning/40 bg-state-warning-soft px-3 py-2 text-sm text-state-warning">
            <Unplug aria-hidden className="mt-0.5 size-4 shrink-0" />
            <span>
              {t("services.unreachable")}
              {s.reason.key ? <span className="ml-1 font-mono text-xs">{text(s.reason)}</span> : null}
            </span>
          </div>
        ) : null}
        {condensed ? null : (
          /* 关键事实：宽屏是一排键值；窄屏是一条可横向滑动的事实胶囊 */
          <dl className="-mx-4 mt-3 scroll-strip gap-2 px-4 narrow:mx-0 narrow:mt-4 narrow:flex-wrap narrow:gap-x-8 narrow:gap-y-2 narrow:px-0 narrow:[mask-image:none]">
            {facts.map(([k, v]) => (
              <div key={k} className="material-rim-subtle flex max-w-[16rem] flex-col rounded-md bg-inset/60 px-3 py-1.5 narrow:max-w-none narrow:bg-transparent narrow:p-0 narrow:after:hidden">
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
  const hostId = useCurrentHostId();
  const can = useAdminVisible("service.adopt", s.name);
  return (
    <p className="mt-2 flex max-w-prose flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-tertiary">
      <span>{t("services.auto.hint")}</span>
      {can ? (
        <AppLink to="/hosts/$hostId/services/adopt" params={{ hostId }} search={takeOverSearch(s)} className="font-medium text-accent-fg hover:underline">
          {t("services.auto.takeOver")}
        </AppLink>
      ) : null}
    </p>
  );
}

function DetailWorkbench({ service: s, search, children }: { service: Service; search: ServiceSearch; children: ReactNode }) {
  const { t, tOr } = useI18n();
  const hostId = useCurrentHostId();
  const { pathname } = useCurrentRoute();
  const terminalVisible = useAdminVisible("service.ext.docker.exec", s.name);
  const base = "/hosts/" + encodeURIComponent(hostId) + "/services/" + encodeURIComponent(s.name);
  const params = { hostId, name: s.name };
  const panels = servicePanels(s);
  const tabs = [
    { key: "overview", label: t("services.tab.overview"), to: "/hosts/$hostId/services/$name" as const, params, search: { ...search }, current: pathname === base || pathname === base + "/" },
    { key: "logs", label: t("services.tab.logs"), to: "/hosts/$hostId/services/$name/logs" as const, params, search: { ...search }, current: pathname === base + "/logs" },
    { key: "metrics", label: t("services.tab.metrics"), to: "/hosts/$hostId/services/$name/metrics" as const, params, search: { ...search }, current: pathname === base + "/metrics" },
    { key: "monitoring", label: t("services.tab.monitoring"), to: "/hosts/$hostId/services/$name/monitoring" as const, params, search: { ...search }, current: pathname === base + "/monitoring" },
    ...[
      ...frontPanels(s).map((id) => ({ id, label: tKey(t, "services.tab.", id) })),
      ...panels.filter((p) => p.kind !== "terminal" || terminalVisible).map((p) => ({ id: p.id, label: tOr(p.title, p.title) })),
    ].map(({ id, label }) => ({
      key: id,
      label,
      to: "/hosts/$hostId/services/$name/x/$panel" as const,
      params: { hostId, name: s.name, panel: id },
      search: { ...search },
      current: pathname === base + "/x/" + id,
    })),
  ];
  const activeIdx = tabs.findIndex((tab) => tab.current);
  const subPath = pathname.startsWith(base) ? pathname.slice(base.length).replace(/^\/+|\/+$/g, "") : "";
  const activeKey = subPath || "overview";

  return (
    <>
      <div className="relative z-1 -mt-3 shrink-0 px-4 pb-2 narrow:px-6">
        <div
          data-surface="workbench-tabs"
          data-panel-tone="glass" className="material-rim inline-flex max-w-full overflow-x-auto rounded-lg border-transparent px-2 py-1 shadow-raised no-scrollbar"
        >
          <TabLinks label={t("services.tabs")} tabs={tabs} />
        </div>
      </div>
      <SpatialPushPullStage
        activeIndex={activeIdx}
        activeKey={activeKey}
        className="flex min-h-0 flex-1 flex-col"
      >
        {children}
      </SpatialPushPullStage>
    </>
  );
}
