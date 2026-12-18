import type { ReactNode } from "react";
import { Activity, ArrowUpRight, Bell, Boxes, Globe, ShieldCheck, ScrollText, ServerCog, Zap } from "lucide-react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import type { ModuleManifest } from "../module-manifest";
import { servicesModule } from "../services/manifest";
import { sitesModule } from "../sites/manifest";
import { certificatesModule } from "../certificates/manifest";
import { identityModule } from "../identity/manifest";
import { auditModule } from "../audit/manifest";
import { usePhaseLabel } from "../services/use-labels";
import { PHASES } from "../services/source";

import { PageScaffold } from "../../layout/PageScaffold";
import { Badge } from "../../components/base/Badge";
import { Skeleton } from "../../components/base/Skeleton";
import { HashText } from "../../components/composite/HashText";
import { Metric } from "../../components/composite/Metric";
import { BandSurface } from "../../components/composite/StatBand";
import { bandCellEdges } from "../../components/composite/band";
import { useResource, usePoll, type LiveResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { describeCause, useAccessState, useAvailability, type OpName } from "../../access";
import { AppLink, type RoutePath, type RouteSearch } from "../../routing";
import { useCertSource } from "../certificates/cert-source-context";
import { expiryTier } from "../certificates/model";
import { useMonitorSource } from "../monitoring/monitor-source-context";
import { useAuditSource } from "../audit/audit-source-context";
import { pairRequests, requestResult } from "../audit/model";
import { ResultBadge } from "../audit/labels";
import { useInbox } from "../notifications/inbox-context";
import { useGatewaySource } from "../sites/gateway-source-context";
import { PhaseBadge } from "../sites/labels";
import { STATUS_POLL_MS, sandboxAbi } from "../sites/model";
import { useOverviewSource } from "./overview-source-context";
import { useServicesSource } from "../services/services-source-context";
import { PhaseText } from "../services/labels";
import { LIST_POLL_MS, phaseColor, phaseCounts } from "../services/model";

/**
 * /overview：一屏看全局。每张卡只读自己模块的真实数据源，没有权限的卡写明原因而不是隐藏；
 */
export function OverviewPage() {
  const i18n = useI18n();
  const { t } = i18n;
  const title = t("module.overview");
  return (
    <PageScaffold title={title} description={t("module.overview.desc")} eyebrow={t("nav.group.operate")} meta={<LiveMeta />} regionLabel={title} hero>
      {/* 信号带：四路关键信号收进同一块仪表面，用发丝线分段，而不是四个雷同的方块 */}
      <BandSurface aria-label={t("overview.signals")}>
        <Gated op="system.health" title={t("overview.health")} icon={<ServerCog aria-hidden className="size-4" />} to="/audit" search={{ layer: "exec" }} place={0}>
          <HealthTile />
        </Gated>
        <Gated op="cert.list" title={t("module.certificates")} icon={<ShieldCheck aria-hidden className="size-4" />} to="/certificates" search={{ expiring: 30 }} place={1}>
          <CertTile />
        </Gated>
        <Gated op="service.monitor.findings" title={t("module.discovery")} icon={<Activity aria-hidden className="size-4" />} to="/discovery" place={2}>
          <MonitorTile />
        </Gated>
        <Segment title={t("module.notifications")} icon={<Bell aria-hidden className="size-4" />} link={{ to: "/notifications" }} place={3}>
          <InboxTile />
        </Segment>
      </BandSurface>
      {/* 主次分栏：左侧主工作区（服务健康、最近请求），右侧网关焦点与快捷入口 */}
      <div className="mt-6 grid grid-cols-1 gap-6 inspector:grid-cols-[minmax(0,1fr)_340px]">
        <div className="stagger flex min-w-0 flex-col gap-6">
          <Gated op="service.list" title={t("module.services")} icon={<Boxes aria-hidden className="size-4" />} to="/services">
            <ServicesTile />
          </Gated>
          <Gated op="audit.authz.list" title={t("overview.recentAudit")} icon={<ScrollText aria-hidden className="size-4" />} to="/audit">
            <RecentAudit />
          </Gated>
        </div>
        <div className="stagger flex min-w-0 flex-col gap-6 [--motion-stagger-step:90ms]">
          <Gated op="gateway.status" title={t("overview.gateway")} icon={<Globe aria-hidden className="size-4" />} to="/sites" accent>
            <GatewayTile />
          </Gated>
          <QuickLinks />
        </div>
      </div>
    </PageScaffold>
  );
}

/** 页头状态摘要：控制服务连接状态与当前节点 */
function LiveMeta() {
  const { t } = useI18n();
  const { online } = useAccessState();
  const host = globalThis.location?.host ?? "";
  return (
    <>
      <Badge tone={online ? "success" : "danger"} dot live={online}>
        {t("status.control")} · {online ? t("status.connected") : t("shell.node.offline")}
      </Badge>
      {host ? <Badge mono>{host}</Badge> : null}
    </>
  );
}

interface TileLink {
  to: RoutePath;
  search?: RouteSearch;
}

/** 打开对应页面的角标链接（link 为空时不给链接） */
function OpenLink({ title, link }: { title: string; link?: TileLink }) {
  const { t } = useI18n();
  if (!link) return null;
  return (
    <AppLink to={link.to} search={link.search} aria-label={t("overview.open", { page: title })} className="rounded-sm p-1 text-fg-tertiary transition-colors duration-fast hover:bg-hover hover:text-fg">
      <ArrowUpRight aria-hidden className="size-4" />
    </AppLink>
  );
}

/** 信号带里的一段：小号标签、大数字、一行注脚 */
function Segment({ title, icon, link, place, children }: { title: string; icon: ReactNode; link?: TileLink; place: number; children: ReactNode }) {
  return (
    <section aria-label={title} className={clsx("flex min-w-0 flex-col p-4 narrow:min-h-36 narrow:p-5", bandCellEdges(place))}>
      <header className="mb-4 flex items-center justify-between gap-2">
        <span className="type-overline flex items-center gap-2">
          <span className="text-accent-fg">{icon}</span>
          {title}
        </span>
        <OpenLink title={title} link={link} />
      </header>
      {children}
    </section>
  );
}

/** 独立面板：头带 + 正文；accent 时顶边有一道品牌航迹光（右栏焦点卡） */
function Pane({ title, icon, link, accent, children }: { title: string; icon: ReactNode; link?: TileLink; accent?: boolean; children: ReactNode }) {
  return (
    <section aria-label={title} className="relative flex flex-col overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) bg-(image:--card-sheen) shadow-(--card-shadow) backdrop-blur-(--surface-blur)">
      {accent ? <div aria-hidden className="trail-line absolute inset-x-0 top-0 opacity-80" /> : null}
      <header className="flex items-center justify-between gap-2 border-b border-line-subtle bg-(image:--card-head-bg) px-5 py-3">
        <span className="type-section flex items-center gap-2 text-fg">
          <span className="text-accent-fg">{icon}</span>
          {title}
        </span>
        <OpenLink title={title} link={link} />
      </header>
      <div className="flex flex-1 flex-col p-5">{children}</div>
    </section>
  );
}

/** 需要读 op 的卡：不可用时写原因，可用时才挂载内容（内容才去读数据）。给了 place 时是信号带的一段，否则是独立面板。 */
function Gated({ op, title, icon, to, search, place, accent, children }: { op: OpName; title: string; icon: ReactNode; to: RoutePath; search?: RouteSearch; place?: number; accent?: boolean; children: ReactNode }) {
  const i18n = useI18n();
  const a = useAvailability(op);
  const link = a.state === "available" ? { to, search } : undefined;
  const body = a.state === "available" ? children : a.state === "pending" ? <Skeleton className="h-10 w-2/3" /> : <p className="text-xs text-fg-tertiary">{describeCause(a.cause, i18n)}</p>;
  if (place !== undefined)
    return (
      <Segment title={title} icon={icon} link={link} place={place}>
        {body}
      </Segment>
    );
  return (
    <Pane title={title} icon={icon} link={link} accent={accent}>
      {body}
    </Pane>
  );
}

const QUICK: readonly { module: ModuleManifest; to: RoutePath; label?: MessageKey; desc: MessageKey }[] = [
  { module: servicesModule, to: "/services/new", label: "overview.quick.newService", desc: "overview.quick.newServiceDesc" },
  { module: sitesModule, to: "/sites", desc: "overview.quick.sitesDesc" },
  { module: certificatesModule, to: "/certificates", desc: "overview.quick.certsDesc" },
  { module: identityModule, to: "/identity/accounts", desc: "overview.quick.accountsDesc" },
  { module: auditModule, to: "/audit", desc: "overview.quick.auditDesc" },
];

/** 快捷入口：只列当前账号能用的模块 */
function QuickLinks() {
  const { t } = useI18n();
  return (
    <Pane title={t("overview.quick")} icon={<Zap aria-hidden className="size-4" />}>
      <ul className="-mx-2 -my-1 flex flex-col">
        {QUICK.map((q) => (
          <QuickLink key={q.to} to={q.to} module={q.module} label={t(q.label ?? q.module.titleKey)} desc={t(q.desc)} />
        ))}
      </ul>
    </Pane>
  );
}

function QuickLink({ to, module, label, desc }: { to: RoutePath; module: ModuleManifest; label: string; desc: string }) {
  const a = useAvailability(module.requires ?? "identity.whoami");
  if (module.requires !== null && a.state === "unavailable") return null;
  const Icon = module.icon;
  return (
    <li>
      <AppLink to={to} className="group flex items-center gap-3 rounded-md px-2 py-2 transition-colors duration-fast hover:bg-hover">
        <span className="grid size-8 shrink-0 place-items-center rounded-md border border-line-subtle bg-inset text-fg-secondary transition-colors duration-fast group-hover:border-accent/40 group-hover:text-accent-fg">
          <Icon aria-hidden className="size-4" strokeWidth={1.75} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium text-fg">{label}</span>
          <span className="truncate text-xs text-fg-tertiary">{desc}</span>
        </span>
        <ArrowUpRight aria-hidden className="size-4 shrink-0 text-fg-disabled transition-[color,transform] duration-fast group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-fg-secondary" />
      </AppLink>
    </li>
  );
}

function Loaded<T>({ resource, children }: { resource: LiveResource<T>; children: (data: T) => ReactNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  if (resource.status === "loading") return <Skeleton className="h-10 w-2/3" />;
  if (resource.status === "error" && resource.data === undefined)
    return (
      <p className="text-xs text-state-danger">
        {t("overview.loadFailed")}{" "}
        <button type="button" onClick={resource.reload} className="underline">
          {t("page.error.retry")}
        </button>
      </p>
    );
  return <>{resource.data === undefined ? null : children(resource.data)}</>;
}

function HealthTile() {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useOverviewSource();
  const health = useResource((signal) => source.health(signal), [source]);
  return (
    <Loaded resource={health}>
      {(h) => (
        <div className="flex flex-1 flex-col justify-between gap-3">
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Metric value={h.operations} label={t("overview.health.operations")} />
            <Metric value={h.failed} tone={h.failed ? "text-state-warning" : undefined} label={t("overview.health.failed")} />
            <Metric value={h.unfinished} tone={h.unfinished ? "text-state-danger" : undefined} label={t("overview.health.unfinished")} />
            {h.rollbackFailed ? (
              <Metric value={h.rollbackFailed} tone="text-state-danger" label={t("overview.health.rollbackFailed")} />
            ) : null}
          </div>
          {/* 链状态是一句完整的话：窄格里允许折成两行，而不是被胶囊截断 */}
          <p className={clsx("flex items-start gap-1.5 text-xs leading-4", h.auditChain === "ok" ? "text-state-success" : "text-state-danger")}>
            <span aria-hidden className={clsx("mt-1 size-1.5 shrink-0 rounded-full bg-current", h.auditChain === "ok" && "animate-node-pulse")} />
            <span className="line-clamp-2">{h.auditChain === "ok" ? t("overview.health.chainOk", { n: h.auditRecords }) : t("overview.health.chainBroken", { detail: h.auditChain })}</span>
          </p>
        </div>
      )}
    </Loaded>
  );
}

function CertTile() {
  const i18n = useI18n();
  const { t, format } = i18n;
  const source = useCertSource();
  const now = useNow();
  const certs = useResource((signal) => source.list(signal), [source]);
  return (
    <Loaded resource={certs}>
      {(all) => {
        const soon = all.filter((c) => expiryTier(c.notAfter, now) !== "ok").sort((a, b) => a.notAfter - b.notAfter);
        const urgent = soon.filter((c) => ["d7", "expired"].includes(expiryTier(c.notAfter, now))).length;
        const next = soon[0];
        return (
          <div className="flex flex-1 flex-col justify-between gap-3">
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <Metric value={soon.length} tone={soon.length ? "text-state-info" : undefined} label={t("cert.stat.d30")} />
              <Metric value={urgent} tone={urgent ? "text-state-danger" : undefined} label={t("cert.stat.d7")} />
            </div>
            <p className="truncate text-xs text-fg-tertiary">{next ? t("overview.cert.next", { name: next.name, when: format.relative(next.notAfter, now) }) : t("overview.cert.allGood", { n: all.length })}</p>
          </div>
        );
      }}
    </Loaded>
  );
}

function MonitorTile() {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useMonitorSource();
  const findings = useResource((signal) => source.findings(true, signal), [source]);
  return (
    <Loaded resource={findings}>
      {(open) => {
        const warn = open.filter((f) => f.severity === "warning").length;
        return (
          <div className="flex flex-1 flex-col justify-between gap-3">
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <Metric value={warn} tone={warn ? "text-state-warning" : undefined} label={t("monitor.stat.warning")} />
              <Metric value={open.length - warn} label={t("monitor.stat.info")} />
            </div>
            <p className="truncate font-mono text-xs text-fg-tertiary">{open.find((f) => f.severity === "warning")?.subject ?? t("overview.monitor.clean")}</p>
          </div>
        );
      }}
    </Loaded>
  );
}

function GatewayTile() {
  const i18n = useI18n();
  const { t, format } = i18n;
  const source = useGatewaySource();
  const now = useNow(STATUS_POLL_MS);
  const status = useResource((signal) => source.status(signal), [source]);
  usePoll(status.reload, STATUS_POLL_MS);
  return (
    <Loaded resource={status}>
      {(s) =>
        s === null ? (
          <p className="text-xs text-fg-tertiary">{t("sites.notConfigured")}</p>
        ) : (
          <div className="flex flex-1 flex-col justify-between gap-3">
            <div className="flex items-end justify-between gap-4">
              <Metric value={"#" + s.generation} label={t("sites.generation")} />
              <PhaseBadge phase={s.phase} />
            </div>
            <p className="truncate text-xs text-fg-tertiary">
              {s.phase === "backoff" && s.retryAt
                ? t("sites.backoffAt", { when: format.relative(s.retryAt, now) })
                : s.sandbox
                  ? t("overview.gateway.line", { sandbox: sandboxText(s.sandbox), n: s.sites })
                  : t("sites.sandbox.noneHint")}
            </p>
          </div>
        )
      }
    </Loaded>
  );
}

/** "landlock ABI 6" → "Landlock ABI 6" */
function sandboxText(sandbox: string): string {
  const abi = sandboxAbi(sandbox);
  return abi === null ? sandbox : "Landlock ABI " + abi;
}

function InboxTile() {
  const i18n = useI18n();
  const { t } = i18n;
  const { state } = useInbox();
  if (!state.loaded) return <Skeleton className="h-10 w-2/3" />;
  const latest = state.items.find((n) => !n.read);
  return (
    <div className="flex flex-1 flex-col justify-between gap-3">
      <Metric value={state.unread} tone={state.unread ? "text-accent-fg" : undefined} label={t("overview.inbox.unread")} />
      <p className="truncate text-xs text-fg-tertiary">{latest ? i18n.text(latest.title) : t("overview.inbox.none")}</p>
    </div>
  );
}

function RecentAudit() {
  const i18n = useI18n();
  const { t, format } = i18n;
  const source = useAuditSource();
  const now = useNow();
  const records = useResource((signal) => source.authz({ limit: 100 }, null, signal).then((page) => page.items), [source]);
  return (
    <Loaded resource={records}>
      {(all) => {
        const rows = pairRequests(all).slice(0, 8);
        if (!rows.length) return <p className="text-sm text-fg-tertiary">{t("overview.audit.empty")}</p>;
        return (
          <ol className="-mx-2 -my-1 flex flex-col divide-y divide-line-subtle">
            {rows.map((r) => (
              <li key={r.key}>
                <AppLink to="/audit/$layer/$seq" params={{ layer: "authz", seq: String(r.head.seq) }} search={{ range: "all" }} className="flex items-center gap-3 rounded-sm px-2 py-2.5 transition-colors duration-fast hover:bg-hover">
                  <span className="w-20 shrink-0 text-xs text-fg-tertiary">{format.relative(r.head.ts, now)}</span>
                  <span className="w-20 shrink-0 truncate text-sm text-fg">{r.head.account || "—"}</span>
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-fg-secondary">{r.head.op}</span>
                  <ResultBadge result={requestResult(r)} />
                  <span className="hidden compact:inline">
                    <HashText value={r.head.requestId} size={8} />
                  </span>
                </AppLink>
              </li>
            ))}
          </ol>
        );
      }}
    </Loaded>
  );
}

/** 服务：相位分布条与计数，失败、降级、状态不明的逐行列出 */
function ServicesTile() {
  const i18n = useI18n();
  const { t } = i18n;
  const label = usePhaseLabel();
  const source = useServicesSource();
  const services = useResource((signal) => source.list(signal), [source]);
  usePoll(services.reload, LIST_POLL_MS);
  return (
    <Loaded resource={services}>
      {(all) => {
        const counts = phaseCounts(all);
        const attention = all.filter((s) => s.phase === "failed" || s.phase === "degraded" || s.phase === "unknown");
        const present = PHASES.filter((ph) => (counts.get(ph) ?? 0) > 0);
        return (
          <div className="flex flex-1 flex-col gap-5">
            <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
              <Metric value={counts.get("running") ?? 0} tone="text-state-success" label={t("overview.services.running")} />
              <Metric value={all.length} label={t("overview.services.total")} />
              <Metric value={attention.length} tone={attention.length ? "text-state-danger" : undefined} label={t("overview.services.attention")} />
            </div>
            {all.length ? (
              <div>
                <div role="img" aria-label={present.map((ph) => label(ph) + " " + (counts.get(ph) ?? 0)).join(" · ")} className="flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-inset">
                  {present.map((ph) => (
                    <span key={ph} className="h-full first:rounded-l-full last:rounded-r-full" style={{ flexGrow: counts.get(ph) ?? 0, background: phaseColor(ph) }} />
                  ))}
                </div>
                <ul aria-hidden className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-tertiary">
                  {present.map((ph) => (
                    <li key={ph} className="flex items-center gap-1.5">
                      <span className="size-1.5 rounded-full" style={{ background: phaseColor(ph) }} />
                      {label(ph)} <span className="font-mono text-fg-secondary">{counts.get(ph)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {attention.length ? (
              <ul className="-mx-2 flex flex-col divide-y divide-line-subtle border-t border-line-subtle">
                {attention.slice(0, 5).map((s) => (
                  <li key={s.name}>
                    <AppLink to="/services/$name" params={{ name: s.name }} className="flex items-center justify-between gap-3 rounded-sm px-2 py-2.5 text-sm transition-colors duration-fast hover:bg-hover">
                      <span className="truncate font-mono text-fg">{s.name}</span>
                      <PhaseText phase={s.phase} className="text-xs" />
                    </AppLink>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-fg-tertiary">{all.length ? t("overview.services.allGood") : t("services.empty")}</p>
            )}
          </div>
        );
      }}
    </Loaded>
  );
}
