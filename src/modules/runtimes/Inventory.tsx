import { useState, type ReactNode } from "react";
import { ChevronDown, Database, Layers, Network, RefreshCw, Trash2 } from "lucide-react";
import { clsx } from "clsx";
import { showBackendText } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Skeleton } from "../../components/base/Skeleton";
import { ActionButton } from "../../domain-ui/composite/ActionButton";
import { Fields, type Field } from "../../components/composite/Fields";
import { HostCapabilityNotice } from "../../components/composite/HostCapabilityNotice";
import { InlineError } from "../../domain-ui/composite/InlineError";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import { Time } from "../../domain-ui/composite/Time";
import type { DockerImage, DockerNetwork, DockerVolume } from "../../contract/contract";
import { BREAKPOINTS } from "../../primitive/viewport";
import { useViewportWidth } from "../../runtime/viewport";
import { useBytes } from "../../domain-ui/runtime-ext";
import { useHostQuery, queryMatchers, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../ports";
import { useTargetHostCapability } from "../../ports";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { unsupportedReason } from "./model";
import type { RuntimeStatus } from "./source";

type InventoryKind = "image" | "network" | "volume";

/**
 * 镜像、网络与卷的清单。宽屏：镜像一整行，网络与卷并排两列；
 * 手机：顶部一条带计数的分段切换，一次只看一类（不再把三张长列表首尾相接地叠下去）。
 */
export function Inventory({ status }: { status: RuntimeStatus }) {
  const { t } = useI18n();
  const { runtimes: source } = useSources();
  const hostCap = useTargetHostCapability("docker");
  const inventory = useHostQuery((n) => queryKeys.host.runtimes.inventory(n), (signal) => source.inventory(signal), {
    enabled: !hostCap.blocked,
  });
  const narrow = useViewportWidth() < BREAKPOINTS.narrow;
  const [tab, setTab] = useState<InventoryKind>("image");
  return (
    <section aria-label={t("runtimes.inventory")} className="flex flex-col gap-3">
      <header className="flex items-center justify-between gap-3">
        <h2 className="type-overline flex items-center gap-2">
          <Network aria-hidden className="size-3.5" />
          {t("runtimes.inventory")}
        </h2>
        <Button size="sm" variant="ghost" icon={<RefreshCw aria-hidden className="size-3.5" />} unavailableReason={hostCap.reason} onClick={inventory.reload}>
          {t("common.refresh")}
        </Button>
      </header>
      {hostCap.blocked ? (
        <HostCapabilityNotice message={hostCap.reason} tone="blocked" />
      ) : (
      <ResourceView resource={inventory} skeleton={<Skeleton className="h-40 w-full" />}>
        {(inv) => {
          const lists: Record<InventoryKind, ReactNode> = {
            image: <ImageList images={inv.images} />,
            network: (
              <InventoryList kind="network" icon={<Network aria-hidden className="size-4" />} count={inv.networks.length}>
                {inv.networks.map((n) => (
                  <NetworkRow key={n.id} network={n} status={status} />
                ))}
              </InventoryList>
            ),
            volume: (
              <InventoryList kind="volume" icon={<Database aria-hidden className="size-4" />} count={inv.volumes.length}>
                {inv.volumes.map((v) => (
                  <VolumeRow key={v.name} volume={v} status={status} />
                ))}
              </InventoryList>
            ),
          };
          if (!narrow) {
            return (
              <div className="grid grid-cols-1 gap-4 compact:grid-cols-2">
                <div className="compact:col-span-2">{lists.image}</div>
                {lists.network}
                {lists.volume}
              </div>
            );
          }
          const counts: Record<InventoryKind, number> = { image: inv.images.length, network: inv.networks.length, volume: inv.volumes.length };
          return (
            <div className="flex flex-col gap-3">
              <div role="tablist" aria-label={t("runtimes.inventory")} className="grid grid-cols-3 gap-0.5 rounded-lg border border-line-subtle bg-inset p-1">
                {(["image", "network", "volume"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    onClick={() => setTab(k)}
                    className={clsx("flex min-h-9 items-center justify-center gap-1.5 rounded-md text-sm transition-[background-color,color,box-shadow] duration-normal", tab === k ? "bg-(--card-bg) font-medium text-fg shadow-(--card-shadow)" : "text-fg-tertiary")}
                  >
                    {t(TAB_LABEL[k])}
                    <span className="font-mono text-2xs tabular-nums text-fg-tertiary">{counts[k]}</span>
                  </button>
                ))}
              </div>
              <div role="tabpanel" key={tab} className="animate-rise-in">
                {lists[tab]}
              </div>
            </div>
          );
        }}
      </ResourceView>
      )}
    </section>
  );
}

const TAB_LABEL = { image: "runtimes.inventory.tab.image", network: "runtimes.inventory.tab.network", volume: "runtimes.inventory.tab.volume" } as const;

/** 镜像清单（只读）：按大小从大到小；先列前 6 个，其余一键展开。名字取第一个标签，没有标签写“未打标签”并给短 ID */
function ImageList({ images }: { images: readonly DockerImage[] }) {
  const { t } = useI18n();
  const bytes = useBytes();
  const now = useNow();
  const [all, setAll] = useState(false);
  const sorted = [...images].sort((a, b) => b.size - a.size);
  const shown = all ? sorted : sorted.slice(0, IMAGE_PREVIEW);
  const title = t("runtimes.inventory.images");
  return (
    <section aria-label={title} data-surface="panel" data-panel-tone="glass" className="flex min-h-0 flex-col gap-2 rounded-lg p-4">
      <h3 className="flex items-center gap-2 text-sm font-medium text-fg">
        <span className="grid size-7 place-items-center rounded-md bg-accent-soft text-accent-fg">
          <Layers aria-hidden className="size-4" />
        </span>
        {title}
        <span className="ml-auto text-xs font-normal tabular-nums text-fg-tertiary">{images.length}</span>
      </h3>
      {images.length === 0 ? (
        <p className="py-3 text-sm text-fg-tertiary">{t("runtimes.inventory.noImages")}</p>
      ) : (
        <>
          <ul className="grid grid-cols-1 divide-y divide-line-subtle compact:grid-cols-2 compact:gap-x-6 compact:divide-y-0">
            {shown.map((img) => {
              const [first, ...rest] = img.tags;
              return (
                <li key={img.id} className="flex items-center gap-3 py-2.5 compact:border-b compact:border-line-subtle">
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className={clsx("truncate font-mono text-sm", first ? "text-fg" : "text-fg-tertiary")} title={img.tags.join("\n") || img.id}>
                        {first ?? t("runtimes.inventory.untagged")}
                      </span>
                      {rest.length ? <Badge mono>+{rest.length}</Badge> : null}
                    </span>
                    <span className="flex items-center gap-1.5 text-2xs text-fg-tertiary">
                      <span className="font-mono">{img.id.replace(/^sha256:/, "").slice(0, 12)}</span>
                      {img.created ? (
                        <>
                          <span aria-hidden>·</span>
                          <Time ts={unixSeconds(img.created)} now={now} />
                        </>
                      ) : null}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-sm tabular-nums text-fg-secondary">{bytes(img.size)}</span>
                </li>
              );
            })}
          </ul>
          {sorted.length > IMAGE_PREVIEW ? (
            <Button size="sm" variant="ghost" icon={<ChevronDown aria-hidden className={clsx("size-3.5 transition-transform duration-normal", all && "rotate-180")} />} onClick={() => setAll((v) => !v)} className="self-start">
              {all ? t("runtimes.inventory.showLess") : t("runtimes.inventory.showAll", { n: sorted.length })}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}

const IMAGE_PREVIEW = 6;

function InventoryList({ kind, icon, count, children }: { kind: "network" | "volume"; icon: ReactNode; count: number; children: ReactNode }) {
  const { t } = useI18n();
  const title = t(kind === "network" ? "runtimes.inventory.networks" : "runtimes.inventory.volumes");
  return (
    <section aria-label={title} data-surface="panel" data-panel-tone="glass" className="flex min-h-0 flex-col gap-2 rounded-lg p-4">
      <h3 className="flex items-center gap-2 text-sm font-medium text-fg">
        <span className="grid size-7 place-items-center rounded-md bg-accent-soft text-accent-fg">{icon}</span>
        {title}
        <span className="ml-auto text-xs font-normal tabular-nums text-fg-tertiary">{count}</span>
      </h3>
      {count ? <ul className="flex flex-col divide-y divide-line-subtle">{children}</ul> : <p className="py-3 text-sm text-fg-tertiary">{t(kind === "network" ? "runtimes.inventory.noNetworks" : "runtimes.inventory.noVolumes")}</p>}
    </section>
  );
}

/** 谁在用它：“3 个容器在用”，悬停看全部名字；没人用写“没有容器在用” */
function Users({ users }: { users: readonly string[] }) {
  const { t } = useI18n();
  if (!users.length) return <span className="text-xs text-fg-tertiary">{t("runtimes.inventory.unused")}</span>;
  return (
    <span className="flex flex-wrap items-center gap-1" title={users.join(", ")}>
      {users.slice(0, 3).map((u) => (
        <Badge key={u} tone="info" mono>
          {u}
        </Badge>
      ))}
      {users.length > 3 ? <span className="text-xs text-fg-tertiary">{t("runtimes.inventory.more", { n: users.length - 3 })}</span> : null}
    </span>
  );
}

function RowShell({ name, badges, meta, users, action }: { name: string; badges: ReactNode; meta: ReactNode; users: readonly string[]; action: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="truncate font-mono text-sm text-fg" title={name}>
            {name}
          </span>
          {badges}
        </div>
        <p className="truncate text-xs text-fg-tertiary">{meta}</p>
        <Users users={users} />
      </div>
      {action}
    </li>
  );
}

const labelsText = (labels: Readonly<Record<string, string>>) =>
  Object.entries(labels)
    .map(([k, v]) => k + "=" + v)
    .join("\n");

function NetworkRow({ network: n, status }: { network: DockerNetwork; status: RuntimeStatus }) {
  const { t, text } = useI18n();
  const now = useNow();
  const subnets = n.subnets.map((s) => s.subnet + (s.gateway ? " → " + s.gateway : ""));
  const blocked = showBackendText(unsupportedReason(status, "network.remove"), text) || (n.builtin ? t("runtimes.inventory.builtinReason") : undefined);
  const details: Field[] = [
    [t("runtimes.inventory.driver"), n.driver],
    [t("runtimes.inventory.scope"), n.scope],
    [t("runtimes.inventory.created"), n.created_at ? <Time ts={unixSeconds(n.created_at)} now={now} seconds /> : t("runtimes.inventory.unknown")],
    [t("runtimes.inventory.subnets"), subnets.join("\n"), { mono: true }],
    [t("runtimes.inventory.labels"), labelsText(n.labels), { mono: true }],
    [t("runtimes.inventory.users"), n.users.join("\n"), { mono: true }],
  ];
  return (
    <RemoveRow
      kind="network"
      name={n.name}
      users={n.users}
      blocked={blocked}
      details={details}
     
      row={{
        badges: (
          <>
            <Badge>{n.driver}</Badge>
            {n.builtin ? <Badge tone="info">{t("runtimes.inventory.builtin")}</Badge> : null}
            {n.internal ? <Badge tone="warning">{t("runtimes.inventory.internal")}</Badge> : null}
          </>
        ),
        meta: subnets[0] ?? n.scope,
      }}
    />
  );
}

function VolumeRow({ volume: v, status }: { volume: DockerVolume; status: RuntimeStatus }) {
  const { t, text } = useI18n();
  const now = useNow();
  const details: Field[] = [
    [t("runtimes.inventory.driver"), v.driver],
    [t("runtimes.inventory.scope"), v.scope],
    [t("runtimes.inventory.created"), v.created_at ? <Time ts={unixSeconds(v.created_at)} now={now} seconds /> : t("runtimes.inventory.unknown")],
    [t("runtimes.inventory.mountpoint"), v.mountpoint, { mono: true }],
    [t("runtimes.inventory.labels"), labelsText(v.labels), { mono: true }],
    [t("runtimes.inventory.users"), v.users.join("\n"), { mono: true }],
  ];
  return (
    <RemoveRow
      kind="volume"
      name={v.name}
      users={v.users}
      blocked={showBackendText(unsupportedReason(status, "volume.remove"), text) || undefined}
      details={details}
     
      row={{ badges: <Badge>{v.driver}</Badge>, meta: v.mountpoint || v.scope }}
    />
  );
}

/**
 * 清单里的一行和它的“删除”。引擎自带的（blocked）按钮置灰写原因；被容器用着的照常能打开对话框，里面点名列出容器、确认按钮置灰；
 * 没人用的在对话框里确认（网络普通确认，卷按住确认）。
 */
function RemoveRow({ kind, name, users, blocked, details, row, }: { kind: "network" | "volume"; name: string; users: readonly string[]; blocked?: string; details: readonly Field[]; row: { badges: ReactNode; meta: ReactNode } }) {
  const { t } = useI18n();
  const { runtimes: source } = useSources();
  const hostCap = useTargetHostCapability("docker");
  const effectiveBlocked = hostCap.reason ?? blocked;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const op = kind === "network" ? ("runtime.ext.docker.network.remove" as const) : ("runtime.ext.docker.volume.remove" as const);
  const label = t(kind === "network" ? "runtimes.ext.docker.network.remove" : "runtimes.ext.docker.volume.remove");
  const inUse = users.length > 0 ? t(kind === "network" ? "runtimes.inventory.networkInUse" : "runtimes.inventory.volumeInUse", { n: users.length, names: users.join("、") }) : undefined;
  const removeObject = useActionMutation({
    mutationFn: () => source.ext(op, kind === "network" ? { network: name } : { volume: name }),
    success: () => t(kind === "network" ? "runtimes.ext.done.docker.network.remove" : "runtimes.ext.done.docker.volume.remove", { name }),
    errorToast: false,
    invalidate: [queryMatchers.hostRuntimes],
    onSuccess: () => setOpen(false),
    onError: (err) => setError(err.cause),
  });
  const remove = async () => {
    setError(null);
    await removeObject.run();
  };
  return (
    <RowShell
      name={name}
      badges={row.badges}
      meta={row.meta}
      users={users}
      action={
        <>
          <Button size="sm" variant="ghost" icon={<Trash2 aria-hidden className="size-3.5" />} aria-label={label + " " + name} unavailableReason={effectiveBlocked} onClick={() => (setError(null), setOpen(true))}>
            <span className="hidden narrow:inline">{t("common.delete")}</span>
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent
              title={label + " " + name}
              description={t(kind === "network" ? "runtimes.inventory.networkDesc" : "runtimes.inventory.volumeDesc")}
              width="sm"
              footer={
                <>
                  <Button onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
                  <ActionButton
                    op={op}
                    subject={name}
                    variant="danger"
                    blocked={hostCap.reason ?? inUse}
                    question={t(kind === "network" ? "runtimes.ext.confirm.docker.network.remove" : "runtimes.ext.confirm.docker.volume.remove", { name })}
                    onRun={() => void remove()}
                  >
                    {label}
                  </ActionButton>
                </>
              }
            >
              <div className="flex flex-col gap-4">
                {inUse ? (
                  <p role="alert" className="rounded-md border border-[color-mix(in_srgb,var(--color-state-warning)_40%,transparent)] bg-[color-mix(in_srgb,var(--color-state-warning)_10%,transparent)] px-3 py-2 text-sm text-fg">
                    {inUse}
                  </p>
                ) : null}
                <Fields items={details} className="whitespace-pre-line" />
                {error ? <InlineError error={error} /> : null}
              </div>
            </DialogContent>
          </Dialog>
        </>
      }
    />
  );
}
