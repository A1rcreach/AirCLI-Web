import { clsx } from "clsx";
import { Boxes, ExternalLink, Play, RefreshCw, Sparkles } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { AdminOnly } from "../../access/ui";
import { KpiGridSkeleton, ListSkeleton } from "../../primitive/loading";
import { AppLink, useCurrentHostId } from "../../routing";
import { PageScaffold } from "../../layout/PageScaffold";
import { MetricIcon } from "../../components/visual";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { ActionButton } from "../../components/composite/ActionButton";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { NodeScopeBanner } from "../../components/composite/NodeScopeBanner";
import { useHostQuery, queryKeys, queryMatchers, useActionMutation } from "../../api";
import { useSources } from "../../app/sources-context";
import { RuntimeChip } from "../services/public";
import { EngineConfig } from "./EngineConfig";
import { INSTALL_DOCS, RUNTIME_KINDS, RUNTIME_STATES, runtimeExtGroups, runtimeTone } from "./model";
import { Inventory } from "./Inventory";
import { RuntimeDiskSection } from "./RuntimeDiskSection";
import { RuntimeExtGroupCard } from "./RuntimeExtGroup";
import type { RuntimeStatus } from "./source";

/**
 * /runtimes/$kind：一个运行时的状态与引导，以及它的运行时作用域扩展（按契约声明渲染，决定 51）。
 * 状态四态：就绪、停着（管理员可启动）、连不上（写原因）、未安装（给官方文档，不提供安装）。
 * Docker 就绪时：磁盘占用、引擎配置（管理员）、镜像 / 网络 / 卷的写操作；背后是 Podman 时，引擎不提供的扩展置灰并写原因。
 */

export function RuntimesPage({ kind }: { kind: string }) {
  const { t } = useI18n();
  const hostId = useCurrentHostId();
  const { runtimes: source } = useSources();
  const probe = useHostQuery((n) => queryKeys.host.runtimes.list(n), (signal) => source.list(signal));
  const status = probe.data;
  const title = t("module.runtimes");
  return (
    <PageScaffold
      title={title}
      description={t("module.runtimes.desc")}
      eyebrow={t("nav.host.runtimes")}
      regionLabel={title}
      actions={
        <Button size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={probe.reload}>
          {t("runtimes.probe")}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <NodeScopeBanner />
        <nav aria-label={t("runtimes.tabs")} className={clsx("grid grid-cols-1 gap-2.5", RUNTIME_KINDS.length === 2 ? "narrow:grid-cols-2" : "narrow:grid-cols-3")}>
          {RUNTIME_KINDS.map((k) => {
            const st = status?.[k];
            const state = st?.state ?? "not_installed";
            const tone = runtimeTone(state);
            const active = k === kind;
            return (
              <AppLink
                key={k}
                to="/hosts/$hostId/runtimes/$kind"
                params={{ hostId, kind: k }}
                aria-current={active ? "page" : undefined}
                data-state={active ? "active" : "idle"}
                className={clsx(
                  "hairline-top flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-colors",
                  active
                    ? "surface-hero border-accent/45 shadow-md"
                    : "border-line-subtle bg-surface/75 hover:border-line hover:bg-raised/80",
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <MetricIcon kind="runtimes" tinted size="sm" />
                  <div className="min-w-0">
                  <p className="text-sm font-medium text-fg">{t(("runtimes.kind." + k) as MessageKey)}</p>
                  <p className="mt-0.5 truncate font-mono text-2xs text-fg-tertiary">{st?.version || st?.endpoint || "—"}</p>
                  </div>
                </div>
                {status ? <Badge tone={tone} dot>{t(("runtimes.state." + state) as MessageKey)}</Badge> : null}
              </AppLink>
            );
          })}
        </nav>

        {probe.isPending ? (
          <div className="flex flex-col gap-4">
            <KpiGridSkeleton count={3} columns={3} label={t("common.loading")} />
            <ListSkeleton rows={4} />
          </div>
        ) : !status ? (
          <ErrorCallout error={probe.isError ? probe.error : null} onRetry={probe.reload} />
        ) : (
          <RuntimeBody kind={kind} status={status[kind]} />
        )}
      </div>
    </PageScaffold>
  );
}


function RuntimeBody({ kind, status }: { kind: string; status: RuntimeStatus | undefined }) {
  const { t } = useI18n();
  const groups = runtimeExtGroups(kind);
  const ready = status?.state === "ready";
  return (
    <div className="flex flex-col gap-5 narrow:gap-6">
      <RuntimeHero kind={kind} status={status} />
      {ready && status.flavor === "podman" ? <FlavorNotice status={status} /> : null}
      {ready && kind === "docker" ? <RuntimeDiskSection /> : null}
      {ready && kind === "docker" ? (
        <AdminOnly op="runtime.docker.inventory">
          <Inventory status={status} />
        </AdminOnly>
      ) : null}
      {ready && kind === "docker" ? (
        <AdminOnly op="runtime.ext.docker.engine.show">
          <EngineConfig status={status} />
        </AdminOnly>
      ) : null}
      {ready && groups.length ? (
        <section aria-label={t("runtimes.ext")} className="flex flex-col gap-3">
          <h2 className="type-overline">{t("runtimes.ext")}</h2>
          <div className="grid grid-cols-1 gap-3 narrow:gap-4 compact:grid-cols-3">
            {groups.map((g) => (
              <RuntimeExtGroupCard key={g.group} group={g.group} actions={g.actions} status={status} />
            ))}
          </div>
        </section>
      ) : null}
      {ready && !groups.length && kind !== "docker" ? <p className="text-sm text-fg-tertiary">{t("runtimes.ext.none")}</p> : null}
    </div>
  );
}

/** 运行时的大卡片：状态光环、版本、端点、背后的引擎；停着的给启动（按住确认），未安装的给官方文档 */
function RuntimeHero({ kind, status }: { kind: string; status: RuntimeStatus | undefined }) {
  const { t } = useI18n();
  const { runtimes: source } = useSources();
  const startRuntime = useActionMutation({
    mutationFn: () => source.start(kind),
    success: () => t("runtimes.started", { runtime: kind }),
    invalidate: [queryMatchers.hostRuntimes],
  });
  const state = status?.state ?? "not_installed";
  const tone = runtimeTone(state);
  const color = tone === "success" ? "var(--color-state-success)" : tone === "warning" ? "var(--color-state-warning)" : tone === "danger" ? "var(--color-state-danger)" : "var(--color-fg-tertiary)";
  const stateLabel = (RUNTIME_STATES as readonly string[]).includes(state) ? t(("runtimes.state." + state) as MessageKey) : state;
  const flavor = status?.flavor && status.flavor !== kind ? status.flavor : "";
  return (
    <section aria-label={t("runtimes.status", { runtime: kind })} className="relative overflow-hidden rounded-xl border border-line-subtle bg-surface p-4 narrow:p-6">
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(70% 160% at 0% 0%, color-mix(in srgb, ${color} 18%, transparent), transparent 65%), radial-gradient(50% 120% at 100% 100%, var(--material-glow-secondary), transparent 70%)` }} />
      <div className="relative flex flex-wrap items-center gap-4 narrow:gap-6">
        <div aria-hidden className="relative grid size-14 shrink-0 place-items-center narrow:size-20">
          <span className={clsx("absolute inset-0 rounded-full border", state === "ready" && "animate-node-pulse")} style={{ borderColor: `color-mix(in srgb, ${color} 45%, transparent)` }} />
          <span className="absolute inset-2 rounded-full" style={{ background: `radial-gradient(circle, color-mix(in srgb, ${color} 30%, transparent), transparent 70%)` }} />
          <Boxes className="relative size-6 narrow:size-8" style={{ color }} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <RuntimeChip runtime={kind} />
            <Badge tone={tone} dot>{stateLabel}</Badge>
            {flavor ? (
              <Badge tone="info">
                <Sparkles aria-hidden className="size-3" />
                {t("runtimes.flavor", { flavor: t(("runtimes.flavor." + flavor) as MessageKey) })}
              </Badge>
            ) : null}
          </div>
          <h2 className="type-title text-fg narrow:type-headline">{t(("runtimes.kind." + kind) as MessageKey)}</h2>
          <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 narrow:flex narrow:flex-wrap narrow:gap-x-8">
            <div className="flex flex-col">
              <dt className="type-overline">{t("runtimes.version")}</dt>
              <dd className="font-mono text-sm text-fg">{status?.version || "—"}</dd>
            </div>
            <div className="flex min-w-0 flex-col">
              <dt className="type-overline">{t("runtimes.endpoint")}</dt>
              <dd className="truncate font-mono text-sm text-fg">{status?.endpoint || "—"}</dd>
            </div>
          </dl>
          {status?.reason && state !== "ready" ? <p className="mt-3 text-sm text-state-warning">{status.reason}</p> : null}
        </div>
        <div className="flex w-full flex-col items-stretch gap-2 empty:hidden narrow:w-auto narrow:items-end">
          {state === "stopped" ? (
            <ActionButton op="runtime.start" subject={kind} icon={<Play aria-hidden className="size-3.5" />} onRun={() => void startRuntime.run()}>
              {t("runtimes.start", { runtime: kind })}
            </ActionButton>
          ) : null}
          {state === "not_installed" && INSTALL_DOCS[kind] ? (
            <a href={INSTALL_DOCS[kind]} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm text-accent-fg hover:underline">
              {t("runtimes.install")}
              <ExternalLink aria-hidden className="size-3.5" />
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** 背后是 Podman：说明它经 Docker API 兼容层接入，并列出它不提供的运行时扩展与原因 */
function FlavorNotice({ status }: { status: RuntimeStatus }) {
  const { t, tOr } = useI18n();
  const missing = Object.entries(status.unsupported).sort(([a], [b]) => a.localeCompare(b));
  return (
    <section aria-label={t("runtimes.podman")} className="rounded-lg border border-state-info/40 bg-state-info-soft px-4 py-3">
      <p className="text-sm font-medium text-state-info">{t("runtimes.podman")}</p>
      <p className="mt-1 text-sm text-fg-secondary">{t("runtimes.podman.desc")}</p>
      {missing.length ? (
        <ul className="mt-2 flex flex-col gap-1">
          {missing.map(([name, why]) => (
            <li key={name} className="flex flex-wrap items-baseline gap-2 text-xs">
              <span className="font-medium text-fg">{tOr("runtimes.ext.docker." + name, name)}</span>
              <span className="font-mono text-fg-tertiary">{why}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** 磁盘占用（面板 docker.disk，读 df）：四类各一块，大小、在用数、可回收比例条 */
