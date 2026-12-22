import { useState } from "react";
import { Archive, ArchiveRestore, HardDriveDownload, Info, RefreshCw } from "lucide-react";
import { EmptyState } from "../../components/composite/EmptyState";
import { showBackendText } from "../../i18n/backend-text";
import { useI18n } from "../../i18n/i18n-context";
import { AdminOnly } from "../../access/ui";
import { describeCause, useAvailability } from "../../access";
import { ScrollRegion } from "../../layout/ScrollRegion";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Checkbox } from "../../components/base/Checkbox";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Skeleton } from "../../primitive/loading";
import { ActionButton } from "../../components/composite/ActionButton";
import { InlineError } from "../../components/composite/InlineError";
import { ResourceView } from "../../components/composite/ResourceView";
import { Time } from "../../components/composite/Time";
import { useHostQuery, queryMatchers, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useNow } from "../../primitive/time";
import type { BackupArchive } from "../../contract/contract";
import { useServiceDetail } from "./service-detail-context";
import type { Service } from "./source";
import { useBytes } from "./use-labels";

/**
 * 容器服务的“备份”页签：归档列表（backup.list，新到旧）、“立即备份”（service.backup，选挂载点，缺省全部）、
 * 每个归档的“恢复”（service.restore，管理员、按住确认）。恢复是合并：归档里的文件回到旧内容，归档外新增的文件保留；
 * 容器在跑会被短暂停止再按原状态启动；归档的镜像必须是容器现在的镜像。登记的容器能备份、不能恢复。
 * 备份与恢复不在能力描述符里（计划步骤），按钮看这两个操作的权限与容器状态。
 */
export function BackupPanel() {
  const i18n = useI18n();
  const { t, text } = i18n;
  const { detail } = useServiceDetail();
  const s = detail.info;
  const { services: source } = useSources();
  const list = s.capabilities?.ext["backup.list"] ?? { ok: false, reason: { key: "" } };
  const read = useAvailability("service.ext.docker.backup.list", s.name);
  const archives = useHostQuery((n) => queryKeys.host.services.backups(n, s.name), (signal) => source.backups(s.name, signal), {
    enabled: list.ok && read.state === "available",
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
            <Button variant="ghost" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={archives.reload}>
              {t("common.refresh")}
            </Button>
            <BackupNow service={s} />
          </div>
        </header>
        {!list.ok ? (
          <p className="text-sm text-fg-tertiary">{showBackendText(list.reason, text, t("services.noCaps"))}</p>
        ) : read.state === "unavailable" ? (
          <p className="text-sm text-fg-tertiary">{describeCause(read.cause, i18n)}</p>
        ) : (
          <ResourceView resource={archives} skeleton={<Skeleton className="h-48 w-full" />}>
            {(rows) => (rows && rows.length ? <ArchiveList service={s} archives={rows} /> : <EmptyState size="sm" icon={<Archive className="size-5" />} title={t("services.backup.empty")} />)}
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
  const mounts = mountPoints(s);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<unknown>(null);
  const all = picked.size === mounts.length;
  const backup = useActionMutation({
    mutationFn: () => source.backup(s.name, all ? [] : [...picked]),
    success: (archive) => ({ title: t("services.backup.done", { name: s.name }), description: archive || undefined }),
    errorToast: false,
    invalidate: [queryMatchers.hostServiceDetail(s.name)],
    onSuccess: () => setOpen(false),
    onError: (err) => setError(err.cause),
  });
  const run = async () => {
    setError(null);
    await backup.run();
  };
  const reason = a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : !s.docker ? t("services.noCaps") : undefined;
  return (
    <>
      <Button variant="primary" icon={<HardDriveDownload aria-hidden className="size-3.5" />} unavailableReason={reason} onClick={() => (setPicked(new Set(mounts.map((m) => m.destination))), setError(null), setOpen(true))}>
        {t("services.backup.now")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={t("services.backup.now") + " " + s.name}
          description={t("services.backup.nowDesc")}
          footer={
            <>
              <Button onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
              <ActionButton op="service.backup" resource={s.name} variant="primary" blocked={mounts.length && picked.size === 0 ? t("services.backup.pickMount") : undefined} question={t("services.backup.question", { name: s.name })} onRun={() => void run()}>
                {t("services.backup.start")}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-3">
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

function ArchiveList({ service: s, archives }: { service: Service; archives: readonly BackupArchive[] }) {
  const { t } = useI18n();
  const now = useNow();
  const bytes = useBytes();
  return (
    <ol aria-label={t("services.backup.list")} className="flex flex-col gap-2">
      {archives.map((a, i) => (
        <li key={a.archive} className="material-glass flex flex-wrap items-center gap-4 rounded-lg px-4 py-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-soft text-accent-fg">
            <Archive aria-hidden className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2">
              <span className="truncate font-mono text-sm text-fg">{a.archive}</span>
              {i === 0 ? <Badge tone="success">{t("services.backup.newest")}</Badge> : null}
              {s.docker && a.image !== s.docker.image ? <Badge tone="warning">{t("services.backup.otherImage")}</Badge> : null}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-tertiary">
              <Time ts={a.created_at} now={now} />
              <span>{bytes(a.size)}</span>
              <span className="font-mono">{a.image}</span>
            </p>
            <p className="mt-1.5 flex flex-wrap gap-1">
              {a.mounts.map((m) => (
                <span key={m} className="rounded-xs border border-line-subtle bg-inset px-1.5 py-0.5 font-mono text-2xs text-fg-secondary">
                  {m}
                </span>
              ))}
            </p>
          </div>
          <AdminOnly op="service.restore" resource={s.name}>
            <Restore service={s} archive={a} />
          </AdminOnly>
        </li>
      ))}
    </ol>
  );
}

/** 恢复一个归档：选挂载点（缺省归档里的全部），写明合并语义与停机；镜像不同、登记的容器不能恢复 */
function Restore({ service: s, archive: a }: { service: Service; archive: BackupArchive }) {
  const { t } = useI18n();
  const { services: source } = useSources();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set(a.mounts));
  const [error, setError] = useState<unknown>(null);
  const running = s.docker?.status === "running";
  const blocked = s.origin === "registered" ? t("services.backup.registered") : s.docker && a.image !== s.docker.image ? t("services.backup.imageDiffers", { image: a.image }) : undefined;
  const all = picked.size === a.mounts.length;
  const restore = useActionMutation({
    mutationFn: () => source.restore(s.name, a.archive, all ? [] : [...picked]),
    success: () => t("services.backup.restored", { name: s.name, archive: a.archive }),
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
      <Button icon={<ArchiveRestore aria-hidden className="size-3.5" />} unavailableReason={blocked} onClick={() => (setPicked(new Set(a.mounts)), setError(null), setOpen(true))}>
        {t("services.backup.restore")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={t("services.backup.restoreTitle", { name: s.name })}
          description={a.archive}
          footer={
            <>
              <Button onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
              <ActionButton op="service.restore" resource={s.name} variant="danger" blocked={blocked ?? (picked.size === 0 ? t("services.backup.pickMount") : undefined)} onRun={() => void run()}>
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
            <fieldset className="flex flex-col gap-0.5">
              <legend className="type-label mb-1 text-fg-secondary">{t("services.backup.restoreMounts")}</legend>
              {a.mounts.map((m) => (
                <Checkbox
                  key={m}
                  label={<span className="font-mono">{m}</span>}
                  checked={picked.has(m)}
                  onCheckedChange={(on) => {
                    const next = new Set(picked);
                    if (on) next.add(m);
                    else next.delete(m);
                    setPicked(next);
                  }}
                />
              ))}
            </fieldset>
            {error ? <InlineError error={error} /> : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
