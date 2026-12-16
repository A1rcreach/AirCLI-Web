import type { ReactNode } from "react";
import { Activity, ArrowUpRight, Bell, Boxes, Globe, ShieldCheck, ScrollText, ServerCog } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";

import { PageScaffold } from "../../layout/PageScaffold";
import { Badge } from "../../components/base/Badge";
import { Skeleton } from "../../components/base/Skeleton";
import { HashText } from "../../components/composite/HashText";
import { Metric } from "../../components/composite/Metric";
import { useResource, usePoll, type LiveResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { describeCause, useAvailability, type OpName } from "../../access";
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
import { LIST_POLL_MS, phaseCounts } from "../services/model";

/**
 * /overview：一屏看全局。每张卡只读自己模块的真实数据源，没有权限的卡写明原因而不是隐藏；
 */
export function OverviewPage() {
  const i18n = useI18n();
  const { t } = i18n;
  const title = t("module.overview");
  return (
    <PageScaffold title={title} description={t("module.overview.desc")} eyebrow={t("nav.group.operate")} regionLabel={title} hero>
      <div className="grid grid-cols-1 gap-4 compact:grid-cols-2 inspector:grid-cols-4">
        <Gated op="system.health" title={t("overview.health")} icon={<ServerCog aria-hidden className="size-4" />} to="/audit" search={{ layer: "exec" }}>
          <HealthTile />
        </Gated>
        <Gated op="cert.list" title={t("module.certificates")} icon={<ShieldCheck aria-hidden className="size-4" />} to="/certificates" search={{ expiring: 30 }}>
          <CertTile />
        </Gated>
        <Gated op="service.monitor.findings" title={t("module.discovery")} icon={<Activity aria-hidden className="size-4" />} to="/services/discovery">
          <MonitorTile />
        </Gated>
        <Tile title={t("module.notifications")} icon={<Bell aria-hidden className="size-4" />} link={{ to: "/notifications" }}>
          <InboxTile />
        </Tile>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 inspector:grid-cols-3">
        <div className="inspector:col-span-2">
          <Gated op="audit.authz.list" title={t("overview.recentAudit")} icon={<ScrollText aria-hidden className="size-4" />} to="/audit">
            <RecentAudit />
          </Gated>
        </div>
        <div className="flex flex-col gap-4">
          <Gated op="gateway.status" title={t("overview.gateway")} icon={<Globe aria-hidden className="size-4" />} to="/sites">
            <GatewayTile />
          </Gated>
          <Gated op="service.list" title={t("module.services")} icon={<Boxes aria-hidden className="size-4" />} to="/services">
            <ServicesTile />
          </Gated>
        </div>
      </div>
    </PageScaffold>
  );
}

interface TileLink {
  to: RoutePath;
  search?: RouteSearch;
}

/** 卡片外框：标题、图标、去往的页面（link 为空时不给链接）。 */
function Tile({ title, icon, link, children }: { title: string; icon: ReactNode; link?: TileLink; children: ReactNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  return (
    <section aria-label={title} className="material-glass flex h-full min-h-36 flex-col rounded-lg p-4">
      <header className="mb-3 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-medium text-fg-secondary">
          <span className="text-accent-fg">{icon}</span>
          {title}
        </span>
        {link ? (
          <AppLink to={link.to} search={link.search} aria-label={t("overview.open", { page: title })} className="rounded-sm p-1 text-fg-tertiary hover:bg-hover hover:text-fg">
            <ArrowUpRight aria-hidden className="size-4" />
          </AppLink>
        ) : null}
      </header>
      {children}
    </section>
  );
}

/** 需要读 op 的卡：不可用时写原因，可用时才挂载内容（内容才去读数据）。 */
function Gated({ op, title, icon, to, search, children }: { op: OpName; title: string; icon: ReactNode; to: RoutePath; search?: RouteSearch; children: ReactNode }) {
  const i18n = useI18n();
  const a = useAvailability(op);
  return (
    <Tile title={title} icon={icon} link={a.state === "available" ? { to, search } : undefined}>
      {a.state === "available" ? children : a.state === "pending" ? <Skeleton className="h-10 w-2/3" /> : <p className="text-xs text-fg-tertiary">{describeCause(a.cause, i18n)}</p>}
    </Tile>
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
          <div className="flex gap-6">
            <Metric value={h.operations} label={t("overview.health.operations")} />
            <Metric value={h.failed} tone={h.failed ? "text-state-warning" : undefined} label={t("overview.health.failed")} />
            <Metric value={h.unfinished} tone={h.unfinished ? "text-state-danger" : undefined} label={t("overview.health.unfinished")} />
          </div>
          {h.auditChain === "ok" ? <Badge tone="success" dot>{t("overview.health.chainOk", { n: h.auditRecords })}</Badge> : <Badge tone="danger" dot>{t("overview.health.chainBroken", { detail: h.auditChain })}</Badge>}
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
            <div className="flex gap-6">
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
            <div className="flex gap-6">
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
          <ol className="flex flex-col divide-y divide-line-subtle">
            {rows.map((r) => (
              <li key={r.key}>
                <AppLink to="/audit/$layer/$seq" params={{ layer: "authz", seq: String(r.head.seq) }} search={{ range: "all" }} className="flex items-center gap-3 rounded-sm px-1 py-2 hover:bg-hover">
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

/** 服务：运行中 / 全部，失败、降级、状态不明的列出前几个 */
function ServicesTile() {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useServicesSource();
  const services = useResource((signal) => source.list(signal), [source]);
  usePoll(services.reload, LIST_POLL_MS);
  return (
    <Loaded resource={services}>
      {(all) => {
        const counts = phaseCounts(all);
        const attention = all.filter((s) => s.phase === "failed" || s.phase === "degraded" || s.phase === "unknown");
        return (
          <div className="flex flex-1 flex-col justify-between gap-3">
            <div className="flex gap-6">
              <Metric value={counts.get("running") ?? 0} tone="text-state-success" label={t("overview.services.running")} />
              <Metric value={all.length} label={t("overview.services.total")} />
              <Metric value={attention.length} tone={attention.length ? "text-state-danger" : undefined} label={t("overview.services.attention")} />
            </div>
            {attention.length ? (
              <ul className="flex flex-col gap-1">
                {attention.slice(0, 3).map((s) => (
                  <li key={s.name}>
                    <AppLink to="/services/$name" params={{ name: s.name }} className="flex items-center justify-between gap-2 rounded-sm text-xs hover:bg-hover">
                      <span className="truncate font-mono text-fg-secondary">{s.name}</span>
                      <PhaseText phase={s.phase} />
                    </AppLink>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-fg-tertiary">{all.length ? t("overview.services.allGood") : t("services.empty")}</p>
            )}
          </div>
        );
      }}
    </Loaded>
  );
}
