import type { ReactNode } from "react";
import { clsx } from "clsx";
import { ArrowRight, Check, X } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { Badge } from "../../components/base/Badge";
import { Fields } from "../../components/composite/Fields";
import { HashText } from "../../components/composite/HashText";
import { Sparkline } from "../../components/composite/Sparkline";
import { Time } from "../../components/composite/Time";
import { useNow } from "../../primitive/time";
import { AppLink } from "../../routing";
import { PhaseText } from "./labels";
import { useBytes, useOriginLabel } from "./use-labels";
import { STATS_POLL_MS, STATS_WINDOW_MS, bootEnabled, cpuPercent, dockerPort, dockerStarted } from "./model";
import type { DockerNative, KubeNative } from "./source";
import { useServiceDetail } from "./service-detail-context";

const CAPACITY = STATS_WINDOW_MS / STATS_POLL_MS;

/** 概览标签页：运行状态、期望与实际、规格、unit 来源，以及实时资源的迷你趋势。 */
export function ServiceOverview() {
  const { t, format } = useI18n();
  const { detail } = useServiceDetail();
  const s = detail.info;
  const origin = useOriginLabel();
  const sd = s.systemd;
  const dk = s.docker;
  const kb = s.kube;
  const started = dk ? dockerStarted(dk.startedAt) : null;
  const now = useNow();
  return (
    <ScrollRegion label={t("services.tab.overview")} restorationId="services.tab">
      <div className="grid grid-cols-1 gap-4 p-6 wide:grid-cols-2">
        <Panel title={t("services.overview.desired")} className="wide:col-span-2">
          <DesiredVsActual />
        </Panel>
        <LiveResources />
        <Panel title={t("services.overview.runtime")}>
          {sd ? (
            <Fields
              items={[
                [t("services.sd.active"), <span key="a" className="font-mono text-xs">{sd.activeState + " / " + sd.subState}</span>],
                [t("services.sd.load"), <span key="l" className={clsx("font-mono text-xs", sd.loadState !== "loaded" && "text-state-warning")}>{sd.loadState + (sd.loadError ? " · " + sd.loadError : "")}</span>],
                [t("services.sd.fileState"), <span key="f" className="font-mono text-xs">{sd.unitFileState || "—"}</span>],
                [t("services.fact.pid"), sd.mainPid || null, { mono: true }],
                [t("services.fact.restarts"), sd.restarts, { mono: true }],
                [t("services.sd.exit"), sd.exitStatus ? <span key="e" className="font-mono text-xs text-state-danger">{sd.exitStatus}</span> : <span key="e" className="font-mono text-xs">0</span>],
                [t("services.sd.reload"), sd.canReload ? t("common.yes") : t("common.no")],
              ]}
            />
          ) : dk ? (
            <Fields
              items={[
                [t("services.dk.status"), <span key="s" className="font-mono text-xs">{dk.status + (dk.health ? " / " + dk.health : "")}</span>],
                [t("services.dk.exit"), <span key="e" className={clsx("font-mono text-xs", (dk.exitCode !== 0 || dk.oomKilled) && "text-state-danger")}>{dk.exitCode + (dk.oomKilled ? " · OOM" : "")}</span>],
                [t("services.fact.restarts"), dk.restartCount, { mono: true }],
                [t("services.fact.restartPolicy"), dk.restart, { mono: true }],
                [t("services.fact.started"), started ? format.dateTime(started) : null],
                [t("services.dk.id"), <HashText key="id" value={dk.id} />],
              ]}
            />
          ) : kb ? (
            <Fields
              items={[
                [t("services.fact.workload"), kb.kind + " · " + kb.namespace + "/" + kb.name, { mono: true }],
                [t("services.kube.replicas"), <span key="r" className="font-mono text-xs">{kb.replicas}</span>],
                [t("services.kube.ready"), <span key="rd" className={clsx("font-mono text-xs", kb.ready < kb.replicas && "text-state-warning")}>{kb.ready + " / " + kb.replicas}</span>],
                [t("services.kube.updated"), kb.updated, { mono: true }],
                [t("services.kube.available"), kb.available, { mono: true }],
                [t("services.kube.generation"), <span key="g" className={clsx("font-mono text-xs", kb.observedGeneration < kb.generation && "text-state-warning")}>{kb.observedGeneration + " / " + kb.generation}</span>],
                [t("services.kube.uid"), <HashText key="uid" value={kb.uid} />],
              ]}
            />
          ) : (
            <p className="text-sm text-fg-tertiary">{s.reason || t("services.noNative")}</p>
          )}
        </Panel>
        <Panel title={t("services.overview.spec")}>
          <Fields
            items={[
              [t("services.spec.description"), detail.description],
              [t("services.spec.kind"), s.kind],
              [t("services.spec.origin"), origin(s.origin)],
              [t("services.fact.runAs"), s.runAs, { mono: true }],
              [t("services.spec.ports"), s.ports.length ? s.ports.join(", ") : null, { mono: true }],
              [t("services.spec.dependsOn"), s.dependsOn.length ? <Chips key="d" items={s.dependsOn} /> : null],
              [t("services.spec.target"), s.target, { mono: true }],
              [t("services.spec.revision"), "#" + s.revision, { mono: true }],
              [t("services.changedAt"), s.changedAt > 0 ? <Time key="ch" ts={s.changedAt} now={now} seconds /> : null, { mono: true }],
              [t("services.spec.note"), s.note],
              [t("services.spec.grants"), detail.grants.length ? <Chips key="ap" items={detail.grants} /> : null],
              [t("services.spec.artifact"), detail.artifactDigest ? <HashText key="h" value={detail.artifactDigest} /> : null],
              [t("services.spec.installed"), s.installed ? (detail.stale ? <Badge key="st" tone="warning">{t("services.stale")}</Badge> : t("common.yes")) : t("common.no")],
            ]}
          />
        </Panel>
        <Panel title={t("services.overview.monitor")}>
          <Fields
            items={[
              [t("services.overview.monitorEnabled"), detail.monitor.enabled === null ? "—" : detail.monitor.enabled ? t("common.yes") : t("common.no")],
              [t("services.overview.monitorPaths"), detail.monitor.paths.length ? <Chips key="mp" items={[...detail.monitor.paths]} /> : null, { mono: true }],
              [t("services.overview.externalDeps"), detail.monitor.externalDeps.length ? <Chips key="ed" items={[...detail.monitor.externalDeps]} /> : null, { mono: true }],
              [t("services.overview.history"), detail.monitor.history.enabled ? t("services.overview.historyOn") : t("services.overview.historyOff")],
            ]}
          />
        </Panel>
        {sd ? (
          <Panel title={t("services.overview.unit")} className="wide:col-span-2">
            <Fields
              items={[
                [t("services.sd.fragment"), sd.fragmentPath, { mono: true }],
                [t("services.sd.dropIns"), sd.dropIns.length ? <ul key="di" className="flex flex-col gap-0.5 font-mono text-xs">{sd.dropIns.map((d) => <li key={d}>{d}</li>)}</ul> : null],
                [t("services.sd.user"), [sd.user, sd.group].filter(Boolean).join(" : "), { mono: true }],
                [t("services.sd.workingDir"), sd.workingDir, { mono: true }],
              ]}
            />
            {sd.execStart.length ? (
              <div className="mt-3">
                <p className="type-overline mb-1.5">{t("services.sd.execStart")}</p>
                <pre className="overflow-x-auto rounded-md border border-line-subtle bg-inset px-3 py-2 font-mono text-xs leading-5 text-fg-secondary">
                  {sd.execStart.map((line) => (
                    <div key={line}>
                      <span className="select-none text-accent-fg">$ </span>
                      {line}
                    </div>
                  ))}
                </pre>
              </div>
            ) : null}
          </Panel>
        ) : null}
        {dk ? <ContainerPanel docker={dk} /> : null}
        {kb ? <WorkloadPanel kube={kb} /> : null}
      </div>
    </ScrollRegion>
  );
}

function Panel({ title, className, children, action }: { title: string; className?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section aria-label={title} className={clsx("material-glass flex min-w-0 flex-col rounded-lg p-4", className)}>
      <header className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-fg-secondary">{title}</h3>
        {action}
      </header>
      {children}
    </section>
  );
}

function Chips({ items }: { items: readonly string[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {items.map((x) => (
        <span key={x} className="rounded-sm bg-inset px-1.5 font-mono text-2xs text-fg-secondary">
          {x}
        </span>
      ))}
    </span>
  );
}

/** 期望与实际：左边是契约里的期望，右边是运行时报告的现状，对不上的一行标出来 */
function DesiredVsActual() {
  const { t } = useI18n();
  const { detail } = useServiceDetail();
  const s = detail.info;
  const boot = bootEnabled(s);
  if (!s.desired) return <p className="text-sm text-fg-tertiary">{t("services.desired.none")}</p>;
  const rows: { key: string; label: string; want: ReactNode; have: ReactNode; ok: boolean | null }[] = [
    { key: "state", label: t("services.desired.state"), want: <span className="font-mono text-xs">{s.desired.state}</span>, have: <PhaseText phase={s.phase} />, ok: s.desired.state === "running" ? s.phase === "running" : s.desired.state === "stopped" ? s.phase === "stopped" : null },
    {
      key: "boot",
      label: t("services.desired.boot"),
      want: s.desired.enabled === null ? "—" : s.desired.enabled ? t("services.boot.on") : t("services.boot.off"),
      have: boot === null ? <span className="font-mono text-xs">{s.systemd?.unitFileState || "—"}</span> : boot ? t("services.boot.on") : t("services.boot.off"),
      ok: s.desired.enabled === null || boot === null ? null : s.desired.enabled === boot,
    },
    ...(s.kube && s.ref.workload && s.kube.kind !== "daemonset"
      ? [
          {
            key: "replicas",
            label: t("services.kube.replicas"),
            want: <span className="font-mono text-xs">{s.desired.state === "stopped" ? 0 : s.ref.workload.replicas}</span>,
            have: <span className="font-mono text-xs">{s.kube.replicas}</span>,
            ok: s.kube.replicas === (s.desired.state === "stopped" ? 0 : s.ref.workload.replicas),
          },
        ]
      : []),
  ].filter((r) => r.key !== "boot" || s.systemd || s.desired?.enabled !== null);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[minmax(6rem,auto)_1fr_auto_1fr_auto] items-center gap-x-4 gap-y-2 text-sm">
        <span />
        <span className="type-overline">{t("services.desired.want")}</span>
        <span />
        <span className="type-overline">{t("services.desired.have")}</span>
        <span />
        {rows.map((r) => (
          <div key={r.key} className="contents">
            <span className="text-fg-tertiary">{r.label}</span>
            <span className="text-fg-secondary">{r.want}</span>
            <ArrowRight aria-hidden className="size-3.5 text-fg-tertiary" />
            <span className="text-fg">{r.have}</span>
            <span className="justify-self-end">
              {r.ok === null ? null : r.ok ? (
                <span className="inline-flex items-center gap-1 text-xs text-state-success">
                  <Check aria-hidden className="size-3.5" />
                  {t("services.desired.match")}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-state-warning">
                  <X aria-hidden className="size-3.5" />
                  {t("services.desired.mismatch")}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
      <p className="text-xs text-fg-tertiary">{t("services.desired.policy", { policy: s.desired.policy })}</p>
    </div>
  );
}

/** 实时资源的迷你版：CPU 与内存两条趋势，点进资源页看全 */
function LiveResources() {
  const { t, locale } = useI18n();
  const { detail, stats } = useServiceDetail();
  const bytes = useBytes();
  const cpu = stats.samples.map((s, i) => cpuPercent(stats.samples[i - 1], s));
  const mem = stats.samples.map((s) => (s.sample.memBytes < 0 ? null : s.sample.memBytes));
  const last = stats.samples[stats.samples.length - 1];
  const lastCpu = cpu[cpu.length - 1];
  const pct = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  return (
    <Panel
      title={t("services.overview.live")}
      className="wide:col-span-2"
      action={
        <AppLink to="/services/$name/metrics" params={{ name: detail.info.name }} className="inline-flex items-center gap-1 text-xs text-accent-fg hover:text-accent-fg-hover">
          {t("services.tab.metrics")}
          <ArrowRight aria-hidden className="size-3" />
        </AppLink>
      }
    >
      {!stats.support.ok ? (
        <p className="text-sm text-fg-tertiary">{stats.support.reason}</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 compact:grid-cols-2">
          <div className="flex items-end gap-4">
            <div className="w-32 shrink-0">
              <p className="type-overline">CPU</p>
              <p className="type-metric whitespace-nowrap text-fg">{lastCpu === null || lastCpu === undefined ? "—" : pct.format(lastCpu) + "%"}</p>
            </div>
            <Sparkline label={t("services.metric.cpu")} values={cpu} capacity={CAPACITY} className="h-12 w-full" />
          </div>
          <div className="flex items-end gap-4">
            <div className="w-32 shrink-0">
              <p className="type-overline">{t("services.metric.mem")}</p>
              <p className="type-metric whitespace-nowrap text-fg">{last && last.sample.memBytes >= 0 ? bytes(last.sample.memBytes) : "—"}</p>
            </div>
            <Sparkline label={t("services.metric.mem")} values={mem} capacity={CAPACITY} color="var(--color-decor-warm)" className="h-12 w-full" />
          </div>
        </div>
      )}
    </Panel>
  );
}

/**
 * 工作负载的原生报告（native.kube，只读观测）：镜像、谁在管它（HPA、GitOps、Helm 的提醒）、选择器、Pod 一行一个（等什么写出来）、标签。
 * Pod 详情与修订历史在各自的面板标签里。
 */
function WorkloadPanel({ kube: k }: { kube: KubeNative }) {
  const { t } = useI18n();
  const labels = Object.entries(k.labels).sort(([a], [b]) => a.localeCompare(b));
  return (
    <Panel title={t("services.overview.workload")} className="wide:col-span-2">
      <Fields
        items={[
          [t("services.fact.image"), k.images.length ? <Chips key="i" items={k.images} /> : null],
          [t("services.fact.hpa"), k.hpa, { mono: true }],
          [
            t("services.fact.managedBy"),
            k.managedBy || k.helm ? (
              <span key="m" className="flex flex-wrap items-center gap-1.5">
                {k.managedBy ? <Badge tone="info">{k.managedBy}</Badge> : null}
                {k.helm ? <Badge tone="warning">Helm</Badge> : null}
              </span>
            ) : null,
          ],
          [t("services.kube.selector"), k.selector, { mono: true }],
        ]}
      />
      {k.managedBy ? <p className="mt-3 text-xs text-state-warning">{t("services.kube.managedNote", { by: k.managedBy })}</p> : null}
      {k.helm ? <p className="mt-3 text-xs text-state-warning">{t("services.kube.helmNote")}</p> : null}
      <div className="mt-4">
        <p className="type-overline mb-1.5">{t("services.kube.pods", { n: k.pods.length })}</p>
        {k.pods.length === 0 ? (
          <p className="text-sm text-fg-tertiary">{t("services.kube.noPods")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line-subtle overflow-hidden rounded-md border border-line-subtle bg-inset font-mono text-xs">
            {k.pods.map((p) => (
              <li key={p.name} className="grid grid-cols-[minmax(0,1fr)_5rem_3rem_minmax(0,auto)] items-center gap-3 px-3 py-1.5">
                <span className="truncate text-fg" title={p.name}>{p.name}</span>
                <span className={clsx(p.ready ? "text-state-success" : "text-state-warning")}>{p.phase}</span>
                <span className="text-fg-tertiary" title={t("services.fact.restarts")}>{"↻ " + p.restarts}</span>
                <span className="truncate text-state-warning" title={p.waiting}>{p.waiting}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {labels.length ? (
        <div className="mt-4">
          <p className="type-overline mb-1.5">{t("services.dk.labels")}</p>
          <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-0.5 font-mono text-2xs">
            {labels.map(([key, v]) => (
              <div key={key} className="contents">
                <dt className="truncate text-fg-tertiary" title={key}>{key}</dt>
                <dd className="truncate text-fg-secondary" title={v}>{v || "—"}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </Panel>
  );
}

/** 容器的原生报告：镜像、端口映射、挂载、网络、标签（native.docker，只读观测） */
function ContainerPanel({ docker: d }: { docker: DockerNative }) {
  const { t } = useI18n();
  const labels = Object.entries(d.labels).sort(([a], [b]) => a.localeCompare(b));
  return (
    <Panel title={t("services.overview.container")} className="wide:col-span-2">
      <Fields
        items={[
          [t("services.fact.image"), d.image, { mono: true }],
          [t("services.dk.imageId"), d.imageId ? <HashText key="ii" value={d.imageId} /> : null],
          [t("services.fact.ports"), d.ports.length ? <Chips key="p" items={d.ports.map(dockerPort)} /> : null],
          [t("services.dk.networks"), d.networks.length ? <Chips key="n" items={d.networks} /> : null],
        ]}
      />
      {d.mounts.length ? (
        <div className="mt-4">
          <p className="type-overline mb-1.5">{t("services.dk.mounts")}</p>
          <ul className="flex flex-col divide-y divide-line-subtle overflow-hidden rounded-md border border-line-subtle bg-inset font-mono text-xs">
            {d.mounts.map((m) => (
              <li key={m.destination} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2 px-3 py-1.5">
                <span className="text-2xs uppercase tracking-wide text-fg-tertiary">{m.type}</span>
                <span className="truncate text-fg-secondary" title={m.source}>{m.source || "—"}</span>
                <ArrowRight aria-hidden className="size-3 text-fg-tertiary" />
                <span className="truncate text-fg" title={m.destination}>{m.destination}</span>
                <Badge tone={m.rw ? "neutral" : "info"} mono>{m.rw ? "rw" : "ro"}</Badge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {labels.length ? (
        <div className="mt-4">
          <p className="type-overline mb-1.5">{t("services.dk.labels")}</p>
          <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-0.5 font-mono text-2xs">
            {labels.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="truncate text-fg-tertiary" title={k}>{k}</dt>
                <dd className="truncate text-fg-secondary" title={v}>{v || "—"}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </Panel>
  );
}
