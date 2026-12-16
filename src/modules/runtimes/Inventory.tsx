import { useState, type ReactNode } from "react";
import { Database, Network, RefreshCw, Trash2 } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Skeleton } from "../../components/base/Skeleton";
import { useToast } from "../../components/base/toast-context";
import { ActionButton } from "../../components/composite/ActionButton";
import { Fields, type Field } from "../../components/composite/Fields";
import { InlineError } from "../../components/composite/InlineError";
import { ResourceView } from "../../components/composite/ResourceView";
import { Time } from "../../components/composite/Time";
import type { DockerNetwork, DockerVolume } from "../../contract/contract";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { unsupportedReason } from "./model";
import { useRuntimesSource } from "./runtimes-source-context";
import type { RuntimeStatus } from "./source";

/**
 * 网络与卷的清单（runtime.docker.inventory，管理员才读得到）：每一项带驱动、创建时间、标签和正在使用它的容器名。
 * 删除只能从清单里选（对话框里的名字来自清单项，不手输）：被容器用着的不让删、对话框里点名列出容器，引擎自带的网络不让删；
 * 删卷是 critical（按住确认，连数据一起删），删网络是普通确认。删完重新读清单。
 */
export function Inventory({ status, rev, onChanged }: { status: RuntimeStatus; rev: number; onChanged: () => void }) {
  const { t } = useI18n();
  const source = useRuntimesSource();
  const inventory = useResource((signal) => source.inventory(signal), [source, rev]);
  return (
    <section aria-label={t("runtimes.inventory")} className="flex flex-col gap-3">
      <header className="flex items-center justify-between gap-3">
        <h2 className="type-overline flex items-center gap-2">
          <Network aria-hidden className="size-3.5" />
          {t("runtimes.inventory")}
        </h2>
        <Button size="sm" variant="ghost" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={inventory.reload}>
          {t("common.refresh")}
        </Button>
      </header>
      <ResourceView resource={inventory} skeleton={<Skeleton className="h-40 w-full" />}>
        {(inv) => (
          <div className="grid grid-cols-1 gap-4 compact:grid-cols-2">
            <InventoryList kind="network" icon={<Network aria-hidden className="size-4" />} count={inv.networks.length}>
              {inv.networks.map((n) => (
                <NetworkRow key={n.id} network={n} status={status} onRemoved={onChanged} />
              ))}
            </InventoryList>
            <InventoryList kind="volume" icon={<Database aria-hidden className="size-4" />} count={inv.volumes.length}>
              {inv.volumes.map((v) => (
                <VolumeRow key={v.name} volume={v} status={status} onRemoved={onChanged} />
              ))}
            </InventoryList>
          </div>
        )}
      </ResourceView>
    </section>
  );
}

function InventoryList({ kind, icon, count, children }: { kind: "network" | "volume"; icon: ReactNode; count: number; children: ReactNode }) {
  const { t } = useI18n();
  const title = t(kind === "network" ? "runtimes.inventory.networks" : "runtimes.inventory.volumes");
  return (
    <section aria-label={title} className="material-glass flex min-h-0 flex-col gap-2 rounded-lg p-4">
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

function NetworkRow({ network: n, status, onRemoved }: { network: DockerNetwork; status: RuntimeStatus; onRemoved: () => void }) {
  const { t } = useI18n();
  const now = useNow();
  const subnets = n.subnets.map((s) => s.subnet + (s.gateway ? " → " + s.gateway : ""));
  const blocked = unsupportedReason(status, "network.remove") ?? (n.builtin ? t("runtimes.inventory.builtinReason") : undefined);
  const details: Field[] = [
    [t("runtimes.inventory.driver"), n.driver],
    [t("runtimes.inventory.scope"), n.scope],
    [t("runtimes.inventory.created"), n.created_at ? <Time ts={n.created_at} now={now} seconds /> : t("runtimes.inventory.unknown")],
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
      onRemoved={onRemoved}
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

function VolumeRow({ volume: v, status, onRemoved }: { volume: DockerVolume; status: RuntimeStatus; onRemoved: () => void }) {
  const { t } = useI18n();
  const now = useNow();
  const details: Field[] = [
    [t("runtimes.inventory.driver"), v.driver],
    [t("runtimes.inventory.scope"), v.scope],
    [t("runtimes.inventory.created"), v.created_at ? <Time ts={v.created_at} now={now} seconds /> : t("runtimes.inventory.unknown")],
    [t("runtimes.inventory.mountpoint"), v.mountpoint, { mono: true }],
    [t("runtimes.inventory.labels"), labelsText(v.labels), { mono: true }],
    [t("runtimes.inventory.users"), v.users.join("\n"), { mono: true }],
  ];
  return (
    <RemoveRow
      kind="volume"
      name={v.name}
      users={v.users}
      blocked={unsupportedReason(status, "volume.remove")}
      details={details}
      onRemoved={onRemoved}
      row={{ badges: <Badge>{v.driver}</Badge>, meta: v.mountpoint || v.scope }}
    />
  );
}

/**
 * 清单里的一行和它的“删除”。引擎自带的（blocked）按钮置灰写原因；被容器用着的照常能打开对话框，里面点名列出容器、确认按钮置灰；
 * 没人用的在对话框里确认（网络普通确认，卷按住确认）。
 */
function RemoveRow({ kind, name, users, blocked, details, row, onRemoved }: { kind: "network" | "volume"; name: string; users: readonly string[]; blocked?: string; details: readonly Field[]; row: { badges: ReactNode; meta: ReactNode }; onRemoved: () => void }) {
  const { t } = useI18n();
  const source = useRuntimesSource();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const op = kind === "network" ? ("runtime.ext.docker.network.remove" as const) : ("runtime.ext.docker.volume.remove" as const);
  const label = t(kind === "network" ? "runtimes.ext.docker.network.remove" : "runtimes.ext.docker.volume.remove");
  const inUse = users.length > 0 ? t(kind === "network" ? "runtimes.inventory.networkInUse" : "runtimes.inventory.volumeInUse", { n: users.length, names: users.join("、") }) : undefined;
  const remove = async () => {
    setError(null);
    try {
      await source.ext(op, kind === "network" ? { network: name } : { volume: name });
    } catch (err) {
      setError(err);
      return;
    }
    toast({ title: t(kind === "network" ? "runtimes.ext.done.docker.network.remove" : "runtimes.ext.done.docker.volume.remove", { name }), tone: "success" });
    setOpen(false);
    onRemoved();
  };
  return (
    <RowShell
      name={name}
      badges={row.badges}
      meta={row.meta}
      users={users}
      action={
        <>
          <Button size="sm" variant="ghost" icon={<Trash2 aria-hidden className="size-3.5" />} aria-label={label + " " + name} unavailableReason={blocked} onClick={() => (setError(null), setOpen(true))}>
            {t("common.delete")}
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
                    blocked={inUse}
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
