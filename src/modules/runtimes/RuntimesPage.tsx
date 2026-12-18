import { useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { Boxes, Database, ExternalLink, HardDrive, Layers, Network, Play, RefreshCw, Sparkles } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { AdminOnly, describeCause, useAvailability } from "../../access";
import { PageScaffold } from "../../layout/PageScaffold";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Skeleton } from "../../components/base/Skeleton";
import { useToast } from "../../components/base/toast-context";
import { ActionButton } from "../../components/composite/ActionButton";
import { ErrorCallout } from "../../components/composite/ErrorCallout";
import { InlineError } from "../../components/composite/InlineError";
import { ResourceView } from "../../components/composite/ResourceView";
import { TabLinks } from "../../components/composite/TabLinks";
import { NodeScopeBanner } from "../../components/composite/NodeScopeBanner";
import { StorageDonutChart } from "../../components/charts";
import { useRunAction } from "../../components/composite/run-action";
import { useHostQuery } from "../../api";
import { useSources } from "../../app/sources-context";
import { RuntimeChip } from "../services/labels";
import { useBytes } from "../services/use-labels";
import type { ExtAction } from "../services/ext";
import { ExtFields } from "../services/ExtForm";
import { useExtForm } from "../services/ext-form";
import { BREAKPOINTS, useViewportWidth } from "../../layout/viewport";
import { EngineConfig } from "./EngineConfig";
import { INSTALL_DOCS, RUNTIME_KINDS, RUNTIME_STATES, reclaimRatio, runtimeExtGroups, runtimeTone, unsupportedReason } from "./model";
import { Inventory } from "./Inventory";
import type { DiskUsage, RuntimeStatus } from "./source";

const GROUP_ICON: Record<string, ReactNode> = {
  image: <Layers aria-hidden className="size-4" />,
  network: <Network aria-hidden className="size-4" />,
  volume: <Database aria-hidden className="size-4" />,
};

/**
 * /runtimes/$kind：一个运行时的状态与引导，以及它的运行时作用域扩展（按契约声明渲染，决定 51）。
 * 状态四态：就绪、停着（管理员可启动）、连不上（写原因）、未安装（给官方文档，不提供安装）。
 * Docker 就绪时：磁盘占用、引擎配置（管理员）、镜像 / 网络 / 卷的写操作；背后是 Podman 时，引擎不提供的扩展置灰并写原因。
 */
export function RuntimesPage({ kind }: { kind: string }) {
  const { t } = useI18n();
  const { runtimes: source } = useSources();
  const probe = useHostQuery(["runtimes", "list"], (signal) => source.list(signal));
  const status = probe.data;
  const title = t("module.runtimes");
  return (
    <PageScaffold
      title={title}
      description={t("module.runtimes.desc")}
      eyebrow={t("nav.group.system")}
      regionLabel={title}
      actions={
        <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={probe.reload}>
          {t("runtimes.probe")}
        </Button>
      }
    >
      <div className="mb-5 flex flex-col gap-4 narrow:mb-6">
        <NodeScopeBanner />
        <TabLinks
          label={t("runtimes.tabs")}
          tabs={RUNTIME_KINDS.map((k) => ({ key: k, label: t(("runtimes.kind." + k) as MessageKey), to: "/runtimes/$kind" as const, params: { kind: k }, current: k === kind }))}
        />
      </div>
      {probe.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : !status ? (
        <ErrorCallout error={probe.isError ? probe.error : null} onRetry={probe.reload} />
      ) : (
        <RuntimeBody kind={kind} status={status[kind]} onChanged={probe.reload} />
      )}
    </PageScaffold>
  );
}

function RuntimeBody({ kind, status, onChanged }: { kind: string; status: RuntimeStatus | undefined; onChanged: () => void }) {
  const { t } = useI18n();
  const [rev, setRev] = useState(0);
  const groups = runtimeExtGroups(kind);
  const ready = status?.state === "ready";
  return (
    <div className="flex flex-col gap-5 narrow:gap-6">
      <RuntimeHero kind={kind} status={status} onChanged={onChanged} />
      {ready && status.flavor === "podman" ? <FlavorNotice status={status} /> : null}
      {ready && kind === "docker" ? <DiskSection rev={rev} /> : null}
      {ready && kind === "docker" ? (
        <AdminOnly op="runtime.docker.inventory">
          <Inventory status={status} rev={rev} onChanged={() => setRev((r) => r + 1)} />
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
              <ExtGroupCard key={g.group} group={g.group} actions={g.actions} status={status} />
            ))}
          </div>
        </section>
      ) : null}
      {ready && !groups.length && kind !== "docker" ? <p className="text-sm text-fg-tertiary">{t("runtimes.ext.none")}</p> : null}
    </div>
  );
}

/** 运行时的大卡片：状态光环、版本、端点、背后的引擎；停着的给启动（按住确认），未安装的给官方文档 */
function RuntimeHero({ kind, status, onChanged }: { kind: string; status: RuntimeStatus | undefined; onChanged: () => void }) {
  const { t } = useI18n();
  const { runtimes: source } = useSources();
  const run = useRunAction();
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
            <ActionButton op="runtime.start" subject={kind} icon={<Play aria-hidden className="size-3.5" />} onRun={() => void run(() => source.start(kind), t("runtimes.started", { runtime: kind })).then((ok) => ok && onChanged())}>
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
function DiskSection({ rev }: { rev: number }) {
  const { t } = useI18n();
  const narrow = useViewportWidth() < BREAKPOINTS.narrow;
  const { runtimes: source } = useSources();
  const disk = useHostQuery(["runtimes", "disk", rev], (signal) => source.disk(signal));
  return (
    <section aria-label={t("panel.docker.disk")} className="flex flex-col gap-3">
      <header className="flex items-center justify-between gap-3">
        <h2 className="type-overline flex items-center gap-2">
          <HardDrive aria-hidden className="size-3.5" />
          {t("panel.docker.disk")}
        </h2>
        <Button size="sm" variant="ghost" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={disk.reload}>
          {t("common.refresh")}
        </Button>
      </header>
      <ResourceView resource={disk} skeleton={<Skeleton className="h-28 w-full" />}>
        {(d) =>
          narrow ? (
            <DiskStack disk={d} />
          ) : (
            <div className="grid grid-cols-1 gap-4 inspector:grid-cols-[minmax(0,1fr)_280px]">
              <DiskTiles disk={d} />
              <div className="rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) p-3 shadow-(--card-shadow)">
                <StorageDonutChart
                  height={210}
                  slices={[
                    { name: t("panel.docker.disk.images"), value: d.images.size },
                    { name: t("panel.docker.disk.containers"), value: d.containers.size },
                    { name: t("panel.docker.disk.volumes"), value: d.volumes.size },
                    { name: t("panel.docker.disk.build_cache"), value: d.build_cache.size },
                  ]}
                />
              </div>
            </div>
          )
        }
      </ResourceView>
    </section>
  );
}

function DiskTiles({ disk }: { disk: DiskUsage }) {
  const { t } = useI18n();
  const bytes = useBytes();
  const rows = [
    ["images", disk.images],
    ["containers", disk.containers],
    ["volumes", disk.volumes],
    ["build_cache", disk.build_cache],
  ] as const;
  return (
    <div className="grid grid-cols-2 gap-3 compact:grid-cols-4">
      {rows.map(([key, u]) => {
        const ratio = reclaimRatio(u);
        return (
          <div key={key} className="material-glass relative overflow-hidden rounded-lg p-4">
            <p className="type-overline">{t(("panel.docker.disk." + key) as MessageKey)}</p>
            <p className="type-metric mt-1 text-fg">{bytes(u.size)}</p>
            <p className="mt-0.5 text-xs text-fg-tertiary">{t("runtimes.disk.count", { n: u.count, active: u.active })}</p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-inset" role="meter" aria-label={t("runtimes.disk.reclaimable")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
              <div className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-accent),var(--color-state-warning))]" style={{ width: ratio * 100 + "%" }} />
            </div>
            <p className="mt-1.5 text-2xs text-fg-tertiary">{t("runtimes.disk.reclaim", { size: bytes(u.reclaimable) })}</p>
          </div>
        );
      })}
    </div>
  );
}

/** 四类占用各自的色（只作数据标记）：镜像、容器、卷、构建缓存 */
const DISK_HUE = {
  images: "var(--color-accent-solid)",
  containers: "var(--color-decor-warm)",
  volumes: "var(--color-info)",
  build_cache: "var(--color-warning)",
} as const;

/**
 * 手机上的磁盘占用：一个总数 + 一条按类别分段的堆叠条，下面每类一行（色点、名字、个数，右侧大小与可回收）。
 * 不再是四块挤在两列里、数字被折成两行的大方块。
 */
function DiskStack({ disk }: { disk: DiskUsage }) {
  const { t } = useI18n();
  const bytes = useBytes();
  const rows = [
    ["images", disk.images],
    ["containers", disk.containers],
    ["volumes", disk.volumes],
    ["build_cache", disk.build_cache],
  ] as const;
  const total = rows.reduce((n, [, u]) => n + u.size, 0);
  const reclaim = rows.reduce((n, [, u]) => n + u.reclaimable, 0);
  return (
    <div className="material-glass flex flex-col gap-3 rounded-lg p-4">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="type-overline">{t("runtimes.disk.total")}</p>
          <p className="type-metric whitespace-nowrap text-fg">{bytes(total)}</p>
        </div>
        <p className="shrink-0 pb-1 text-xs text-fg-tertiary">{t("runtimes.disk.reclaim", { size: bytes(reclaim) })}</p>
      </div>
      <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-inset">
        {rows.map(([key, u]) => (total > 0 && u.size > 0 ? <span key={key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: (u.size / total) * 100 + "%", background: DISK_HUE[key] }} /> : null))}
      </div>
      <ul className="-mx-1 flex flex-col divide-y divide-line-subtle">
        {rows.map(([key, u]) => (
          <li key={key} className="flex items-center gap-3 px-1 py-2.5">
            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: DISK_HUE[key] }} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm text-fg">{t(("panel.docker.disk." + key) as MessageKey)}</span>
              <span className="truncate text-2xs text-fg-tertiary">{t("runtimes.disk.count", { n: u.count, active: u.active })}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end">
              <span className="font-mono text-sm tabular-nums text-fg">{bytes(u.size)}</span>
              <span className="text-2xs text-fg-tertiary">{t("runtimes.disk.reclaim", { size: bytes(u.reclaimable) })}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 一组运行时扩展写（镜像、网络、卷）：契约声明的动作，按 unsupported 与权限决定能不能点；高危的只对管理员出现 */
function ExtGroupCard({ group, actions, status }: { group: string; actions: readonly ExtAction[]; status: RuntimeStatus }) {
  const { t, tOr } = useI18n();
  return (
    <section aria-label={tOr("runtimes.group." + group, group)} className="material-glass flex flex-col gap-3 rounded-lg p-4">
      <h3 className="flex items-center gap-2 text-sm font-medium text-fg">
        <span className="grid size-7 place-items-center rounded-md bg-accent-soft text-accent-fg">{GROUP_ICON[group] ?? <Boxes aria-hidden className="size-4" />}</span>
        {tOr("runtimes.group." + group, group)}
      </h3>
      <p className="text-xs text-fg-tertiary">{tOr("runtimes.group." + group + ".desc", "")}</p>
      <div className="mt-auto flex flex-wrap gap-1.5">
        {actions.map((a) => {
          const button = <RuntimeExtAction key={a.key} action={a} blocked={unsupportedReason(status, a.name)} />;
          return a.danger === "high" ? (
            <AdminOnly key={a.key} op={a.op}>
              {button}
            </AdminOnly>
          ) : (
            button
          );
        })}
      </div>
      {actions.some((a) => a.undo === "final") ? <p className="text-2xs text-fg-tertiary">{t("runtimes.ext.final")}</p> : null}
    </section>
  );
}

/**
 * 一个运行时扩展写：没有参数的按确认档位点一下就做（image.prune）；有参数的先在对话框里按契约填，确认按钮就是 ActionButton。
 * 输入确认（ui.confirm_method = type）时要输入的是对象名（第一个必填参数的值，例如镜像名）。
 */
function RuntimeExtAction({ action, blocked }: { action: ExtAction; blocked?: string }) {
  const i18n = useI18n();
  const { t, tOr } = i18n;
  const { runtimes: source } = useSources();
  const run = useRunAction();
  const toast = useToast();
  const a = useAvailability(action.op);
  const form = useExtForm(action.params);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const label = tOr("runtimes.ext." + action.key, action.name);
  const subjectParam = action.params.find((p) => p.required)?.name;
  const subject = subjectParam ? String(form.args[subjectParam] ?? "") : undefined;
  const question = tOr("runtimes.ext.confirm." + action.key, label + "？", { name: subject ?? "" });
  const done = tOr("runtimes.ext.done." + action.key, label, { name: subject ?? "" });
  const variant = action.danger === "high" ? ("danger" as const) : ("secondary" as const);
  if (!action.params.length) {
    return (
      <ActionButton op={action.op} variant={variant} blocked={blocked} question={question} onRun={() => void run(() => source.ext(action.op, {}), done)}>
        {label}
      </ActionButton>
    );
  }
  const reason = blocked ?? (a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined);
  const submit = async () => {
    setError(null);
    try {
      await source.ext(action.op, form.args);
    } catch (err) {
      setError(err);
      return;
    }
    toast({ title: done, tone: "success" });
    setOpen(false);
  };
  return (
    <>
      <Button variant={variant} unavailableReason={reason} onClick={() => (form.reset(), setError(null), setOpen(true))}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={label}
          description={tOr("runtimes.ext.desc." + action.key, "")}
          width="sm"
          footer={
            <>
              <Button onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
              <ActionButton op={action.op} subject={subject} variant={variant} blocked={blocked ?? (form.problem ? t("services.ext.param.fix") : undefined)} question={question} onRun={() => void submit()}>
                {label}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <ExtFields params={action.params} form={form} labelBase={"runtimes.ext.param." + action.key} />
            {error ? <InlineError error={error} /> : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
