import { useState } from "react";
import { Archive, ArchiveRestore, HardDriveDownload, Info, RefreshCw } from "lucide-react";
import { EmptyState } from "../../components/composite/EmptyState";
import { useI18n } from "../../i18n/i18n-context";
import { AdminOnly } from "../../domain-ui/access";
import { describeCause, useAvailability } from "../../access";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Checkbox } from "../../components/base/Checkbox";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Select } from "../../components/base/Select";
import { Skeleton } from "../../components/base/Skeleton";
import { ActionButton } from "../../domain-ui/composite/ActionButton";
import { HostCapabilityNotice } from "../../components/composite/HostCapabilityNotice";
import { HashText } from "../../components/composite/HashText";
import { InlineError } from "../../domain-ui/composite/InlineError";
import { ResourceView } from "../../domain-ui/composite/ResourceView";
import { Time } from "../../domain-ui/composite/Time";
import { useHostQuery, queryMatchers, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../ports";
import { useTargetHostCapability } from "../../ports";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import type { BackupSnapshotInfo } from "../../contract/contract";
import { useServiceDetail } from "./service-detail-context";
import type { Service } from "./source";
import { useBytes } from "./use-labels";

/**
 * 容器服务的“备份”页签（ACBK v1）：快照列表（backup.snapshot.list）、“立即备份”（service.backup，绑定 policy_id 与挂载点）、
 * 每份快照的“恢复”（service.restore，管理员、critical 确认）。恢复是合并：快照里的文件回到备份内容，新增文件保留。
 * 容器在跑会被短暂停止再按原状态启动；登记的容器能备份、不能恢复。
 */
export function BackupPanel() {
  const i18n = useI18n();
  const { t } = i18n;
  const { detail } = useServiceDetail();
  const s = detail.info;
  const { services: source } = useSources();
  const read = useAvailability("backup.snapshot.list");
  const hostCap = useTargetHostCapability(s.docker ? "docker" : null);
  const snapshots = useHostQuery((n) => queryKeys.host.services.backups(n, s.name), (signal) => source.backups(s.name, signal), {
    enabled: read.state === "available",
  });
  return (
    <ScrollRegion label={t("services.tab.docker.backup")} restorationId="services.tab">
      <div className="flex flex-col gap-4 p-4 narrow:gap-5 narrow:p-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <h3 className="flex items-center gap-2 text-md font-medium text-fg">
              <Archive aria-hidden className="size-4 text-accent-fg" />
              {t("services.backup.title")}
            </h3>
            <p className="mt-1 text-sm text-fg-secondary">{t("services.backup.desc")}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={snapshots.reload}>
              {t("common.refresh")}
            </Button>
            <BackupNow service={s} />
          </div>
        </header>
        <HostCapabilityNotice message={hostCap.hint} tone="stale" />
        {read.state === "unavailable" ? (
          <p className="text-sm text-fg-tertiary">{describeCause(read.cause, i18n)}</p>
        ) : (
          <ResourceView resource={snapshots} skeleton={<Skeleton className="h-48 w-full" />}>
            {(rows) => (rows && rows.length ? <SnapshotList service={s} snapshots={rows} /> : <EmptyState size="sm" icon={<Archive className="size-5" />} title={t("services.backup.empty")} />)}
          </ResourceView>
        )}
      </div>
    </ScrollRegion>
  );
}

/** 容器现在的 bind / volume 挂载点（备份只取这两种） */
const mountPoints = (s: Service) => (s.docker?.mounts ?? []).filter((m) => m.type === "bind" || m.type === "volume");

function BackupNow({ service: s }: { service: Service }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { services: source } = useSources();
  const a = useAvailability("service.backup", s.name);
  const hostCap = useTargetHostCapability(s.docker ? "docker" : null);
  const mounts = mountPoints(s);
  const [open, setOpen] = useState(false);
  const [policyId, setPolicyId] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<unknown>(null);
  const policiesQ = useHostQuery(
    (n) => [...queryKeys.host.services.backups(n, s.name), "policies"] as const,
    (signal) => source.backupPolicies(s.name, signal),
    { enabled: open },
  );
  const policies = policiesQ.data ?? [];
  const effectivePolicyId = policyId || policies[0]?.id || "";
  const all = picked.size === mounts.length;
  const backup = useActionMutation({
    mutationFn: () => source.backup(s.name, effectivePolicyId, all ? [] : [...picked]),
    success: (snapId) => ({ title: t("services.backup.done", { name: s.name }), description: snapId || undefined }),
    errorToast: false,
    invalidate: [queryMatchers.hostServiceDetail(s.name)],
    onSuccess: () => setOpen(false),
    onError: (err) => setError(err.cause),
  });
  const run = async () => {
    setError(null);
    await backup.run();
  };
  const reason = hostCap.reason ?? (a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : !s.docker ? t("services.noCaps") : undefined);
  const blocked = hostCap.reason ?? (!effectivePolicyId
    ? t("services.backup.pickPolicy")
    : mounts.length && picked.size === 0
      ? t("services.backup.pickMount")
      : undefined);

  return (
    <>
      <Button variant="primary" icon={<HardDriveDownload aria-hidden className="size-3.5" />} unavailableReason={reason} onClick={() => (setPicked(new Set(mounts.map((m) => m.destination))), setPolicyId(""), setError(null), setOpen(true))}>
        {t("services.backup.now")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={t("services.backup.now") + " " + s.name}
          description={t("services.backup.nowDesc")}
          footer={
            <>
              <Button onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
              <ActionButton op="service.backup" resource={s.name} variant="primary" blocked={blocked} question={t("services.backup.question", { name: s.name })} onRun={() => void run()}>
                {t("services.backup.start")}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            {policies.length > 0 ? (
              <Select
                label={t("services.backup.policy")}
                value={effectivePolicyId}
                options={policies.map((p) => ({ value: p.id, label: p.name }))}
                onValueChange={setPolicyId}
              />
            ) : (
              <p className="text-sm text-fg-tertiary">{t("services.backup.noPolicy")}</p>
            )}
            {mounts.length ? (
              <fieldset className="flex flex-col gap-0.5">
                <legend className="type-label mb-1 text-fg-secondary">{t("services.backup.mounts")}</legend>
                {mounts.map((m) => (
                  <Checkbox
                    key={m.destination}
                    label={<span className="font-mono">{m.destination}</span>}
                    description={m.type + " · " + m.source}
                    checked={picked.has(m.destination)}
                    onCheckedChange={(on) => {
                      const next = new Set(picked);
                      if (on) next.add(m.destination);
                      else next.delete(m.destination);
                      setPicked(next);
                    }}
                  />
                ))}
              </fieldset>
            ) : (
              <p className="text-sm text-fg-tertiary">{t("services.backup.noMounts")}</p>
            )}
            {error ? <InlineError error={error} /> : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function verifyStateLabel(state: string, t: ReturnType<typeof useI18n>["t"]): string {
  switch (state) {
    case "unverified": return t("backups.verifyState.unverified");
    case "verified_integrity": return t("backups.verifyState.verified_integrity");
    case "verified_restore": return t("backups.verifyState.verified_restore");
    case "verify_failed": return t("backups.verifyState.verify_failed");
    default: return state;
  }
}

function SnapshotList({ service: s, snapshots }: { service: Service; snapshots: readonly BackupSnapshotInfo[] }) {
  const { t } = useI18n();
  const bytes = useBytes();
  const now = useNow(60_000);
  return (
    <ol aria-label={t("services.backup.list")} className="flex flex-col gap-2">
      {snapshots.map((snap, idx) => (
        <li key={snap.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-subtle bg-raised/60 px-4 py-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <HashText value={snap.id} size={14} />
              {idx === 0 ? <Badge tone="neutral">{t("services.backup.newest")}</Badge> : null}
              <Badge tone={snap.verify_state === "verify_failed" ? "danger" : "neutral"} dot={snap.verify_state === "verify_failed"}>
                {verifyStateLabel(snap.verify_state, t)}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono text-2xs tabular-nums text-fg-tertiary">
              <span>{bytes(snap.ciphertext_bytes)}</span>
              <Time ts={unixSeconds(snap.created_at)} now={now} />
            </div>
          </div>
          <AdminOnly op="service.restore" resource={s.name}>
            <RestoreButton service={s} snapshot={snap} />
          </AdminOnly>
        </li>
      ))}
    </ol>
  );
}

function RestoreButton({ service: s, snapshot }: { service: Service; snapshot: BackupSnapshotInfo }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { services: source } = useSources();
  const mounts = mountPoints(s);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<unknown>(null);
  const hostCap = useTargetHostCapability(s.runtime);
  const registered = s.origin === "registered";
  const blocked = hostCap.reason ?? (registered ? t("services.backup.registered") : undefined);
  const running = s.phase === "running";
  const restore = useActionMutation({
    mutationFn: () => source.restore(s.name, snapshot.id, picked.size === mounts.length ? [] : [...picked], []),
    success: () => ({ title: t("services.backup.restored", { archive: snapshot.id, name: s.name }) }),
    errorToast: false,
    invalidate: [queryMatchers.hostServiceDetail(s.name)],
    onSuccess: () => setOpen(false),
    onError: (err) => setError(err.cause),
  });
  const run = async () => {
    setError(null);
    await restore.run();
  };
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        icon={<ArchiveRestore aria-hidden className="size-3.5" />}
        unavailableReason={blocked}
        onClick={() => (setPicked(new Set(mounts.map((m) => m.destination))), setError(null), setOpen(true))}
      >
        {t("services.backup.restore")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={t("services.backup.restoreTitle", { name: s.name })}
          description={snapshot.id}
          footer={
            <>
              <Button onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
              <ActionButton op="service.restore" resource={s.name} variant="danger" blocked={blocked ?? (mounts.length && picked.size === 0 ? t("services.backup.pickMount") : undefined)} onRun={() => void run()}>
                {t("services.backup.restoreConfirm")}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 rounded-md border border-state-info/40 bg-state-info-soft px-3 py-2.5 text-sm text-fg-secondary">
              <p className="flex items-start gap-2 font-medium text-state-info">
                <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
                {t("services.backup.merge")}
              </p>
              <p>{t("services.backup.mergeDesc")}</p>
              <p>{running ? t("services.backup.stops") : t("services.backup.stopped")}</p>
            </div>
            {mounts.length > 0 ? (
              <fieldset className="flex flex-col gap-0.5">
                <legend className="type-label mb-1 text-fg-secondary">{t("services.backup.restoreMounts")}</legend>
                {mounts.map((m) => (
                  <Checkbox
                    key={m.destination}
                    label={<span className="font-mono">{m.destination}</span>}
                    checked={picked.has(m.destination)}
                    onCheckedChange={(on) => {
                      const next = new Set(picked);
                      if (on) next.add(m.destination);
                      else next.delete(m.destination);
                      setPicked(next);
                    }}
                  />
                ))}
              </fieldset>
            ) : null}
            {error ? <InlineError error={error} /> : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
