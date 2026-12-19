import * as m from "motion/react-m";
import { EmptyState } from "../../components/composite/EmptyState";
import { useState } from "react";
import { Plus, RefreshCw, Trash2, History } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { Select } from "../../components/base/Select";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { ActionButton } from "../../components/composite/ActionButton";
import { useDomainQuery, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useNow } from "../../primitive/time";
import { AppLink, useCurrentHostId, useNavigation } from "../../routing";
import { PageScaffold } from "../../layout/PageScaffold";
import { TabLinks } from "../../components/composite/TabLinks";
import { HairlineMeter, KpiTile, MetricIcon } from "../../components/visual";
import { SPRING_SNAPPY } from "../../primitive/motion";
import { JobPhaseBadge } from "./labels";
import { jobReallySucceeded, restoreReadyToConfirm } from "./model";
import type { RestoreJob } from "./source";
import { draftsToRemaps, emptyRemap, validateRemaps, type RemapDraft } from "./remaps";

/** /nodes/restore：异地恢复任务列表与创建（remaps 为数组，可多组）。 */
export function RestoreJobsPage() {
  const { t, format } = useI18n();
  const source = useSources().nodes;
  const now = useNow();
  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const jobs = useDomainQuery(queryKeys.hub.nodes.restoreJobs, (signal) => source.listRestore(signal));
  const nodes = useDomainQuery(queryKeys.hub.nodes.list, (signal) => source.list(signal));
  const [open, setOpen] = useState(false);
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [serviceName, setServiceName] = useState("");
  const [archive, setArchive] = useState("");
  const [sha, setSha] = useState("");
  const [remaps, setRemaps] = useState<RemapDraft[]>([emptyRemap()]);
  const [remapIssues, setRemapIssues] = useState<{ index: number; message: string }[]>([]);

  const columns: Column<RestoreJob>[] = [
    {
      key: "id",
      header: t("nodes.job.id"),
      cell: (j) => (
        <AppLink to="/hosts/$hostId/system/restore/$id" params={{ hostId, id: j.id }} className="font-mono text-xs text-accent-fg hover:underline">
          {j.id}
        </AppLink>
      ),
    },
    {
      key: "phase",
      header: t("nodes.job.phase"),
      cell: (j) => {
        const awaiting = restoreReadyToConfirm(j.phase, j.targetResults);
        const ok = jobReallySucceeded(j.phase, j.targetResults);
        return (
          <span className="flex flex-wrap items-center gap-2">
            <JobPhaseBadge phase={j.phase} />
            <HairlineMeter
              className="max-w-20"
              size="xs"
              value={ok ? 100 : awaiting ? 68 : j.phase === "running" ? 45 : j.phase === "failed" ? 100 : 12}
              tone={ok ? "success" : j.phase === "failed" ? "danger" : awaiting ? "accent" : "warning"}
            />
            {j.phase === "cancelled" ? null : ok ? (
              <Badge tone="success">{t("nodes.restore.statusApplied")}</Badge>
            ) : awaiting ? (
              <Badge tone="info">{t("nodes.restore.statusAwaiting")}</Badge>
            ) : j.phase === "succeeded" ? (
              <span className="text-2xs text-state-warning">{t("nodes.job.notFullyApplied")}</span>
            ) : null}
          </span>
        );
      },
    },
    { key: "svc", header: t("nodes.restore.service"), cell: (j) => <span className="font-mono text-xs">{j.serviceName}</span> },
    { key: "path", header: t("nodes.restore.path"), cell: (j) => <span className="font-mono text-2xs">{j.sourceNodeId} → {j.targetNodeId}</span> },
    { key: "upd", header: t("nodes.job.updated"), cell: (j) => (j.updatedAt ? (format.prefs.relative ? format.relative(j.updatedAt, now) : format.dateTime(j.updatedAt)) : "—") },
  ];

  const patchRemap = (i: number, patch: Partial<RemapDraft>) => {
    setRemaps((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    setRemapIssues([]);
  };

  const resetForm = () => {
    setSourceId("");
    setTargetId("");
    setServiceName("");
    setArchive("");
    setSha("");
    setRemaps([emptyRemap()]);
    setRemapIssues([]);
  };

  const create = async () => {
    const issues = validateRemaps(remaps);
    setRemapIssues(issues);
    const first = issues[0];
    if (first) {
      const where = first.index > 0 ? t("nodes.restore.remapN", { n: first.index }) : t("nodes.restore.remaps");
      throw new Error(where + "：" + localizeRemapIssue(t, first.message));
    }
    if (!sourceId.trim() || !targetId.trim() || !serviceName.trim() || !archive.trim() || !sha.trim()) {
      throw new Error(t("nodes.restore.createIncomplete"));
    }
    const job = await source.createRestore({
      sourceNodeId: sourceId.trim(),
      targetNodeId: targetId.trim(),
      serviceName: serviceName.trim(),
      archive: archive.trim(),
      contentSha256: sha.trim(),
      remaps: draftsToRemaps(remaps),
    });
    setOpen(false);
    resetForm();
    void navigate({ to: "/hosts/$hostId/system/restore/$id", params: { hostId, id: job.id } });
  };
  const createJob = useActionMutation({
    mutationFn: create,
    success: () => t("nodes.restore.created"),
    invalidate: [queryKeys.hub.nodes.restoreJobs],
  });

  return (
    <PageScaffold
      title={t("host.tab.restore")}
      description={t("nodes.restore.listHint")}
      eyebrow={t("nav.host.system")}
      regionLabel={t("host.tab.restore")}
      tabs={
        <TabLinks
          variant="underline"
          label={t("nav.host.system")}
          tabs={[
            { key: "info", label: t("host.tab.systemInfo"), to: "/hosts/$hostId/system", params: { hostId }, current: false },
            { key: "sync", label: t("host.tab.sync"), to: "/hosts/$hostId/system/sync", params: { hostId }, current: false },
            { key: "restore", label: t("host.tab.restore"), to: "/hosts/$hostId/system/restore", params: { hostId }, current: true },
          ]}
        />
      }
      actions={
        <div className="flex gap-2">
          <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={jobs.reload}>
            {t("common.refresh")}
          </Button>
          <Button
            variant="primary"
            icon={<Plus aria-hidden className="size-3.5" />}
            onClick={() => {
              resetForm();
              setOpen(true);
            }}
          >
            {t("nodes.restore.create")}
          </Button>
        </div>
      }
    >
      <ResourceView resource={jobs}>
        {(list) => (
          <div className="flex flex-col gap-4">
            <m.section
              aria-label={t("nodes.tab.restore")}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_SNAPPY}
              className="grid grid-cols-2 gap-2.5 narrow:grid-cols-4"
            >
              <KpiTile label={t("nodes.tab.restore")} value={list.length} icon="restore" iconTinted />
              <KpiTile
                label={t("nodes.restore.statusAwaiting")}
                value={list.filter((j) => restoreReadyToConfirm(j.phase, j.targetResults)).length}
                tone="info"
                icon="uptime"
                iconTinted
              />
              <KpiTile
                label={t("nodes.restore.statusApplied")}
                value={list.filter((j) => jobReallySucceeded(j.phase, j.targetResults)).length}
                tone="success"
                icon="security"
                iconTinted
                meter={list.length > 0 ? { value: (list.filter((j) => jobReallySucceeded(j.phase, j.targetResults)).length / list.length) * 100, tone: "success" } : undefined}
              />
              <KpiTile
                label={t("nodes.job.failed")}
                value={list.filter((j) => j.phase === "failed").length}
                tone={list.some((j) => j.phase === "failed") ? "danger" : "default"}
                icon="alerts"
                iconTinted
              />
            </m.section>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <MetricIcon kind="restore" tinted size="sm" />
                <div>
                  <h2 className="type-title text-fg">{t("nodes.tab.restore")}</h2>
                  <p className="mt-0.5 text-sm text-fg-secondary">{t("nodes.restore.listHint")}</p>
                </div>
              </div>
              <span className="font-mono text-xs text-fg-tertiary">{t("nodes.restore.count", { n: list.length })}</span>
            </div>
            {list.length === 0 ? (
              <EmptyState icon={<History className="size-5" />} title={t("nodes.restore.empty")} description={t("nodes.restore.emptyHint")} />
            ) : (
              <DataTable
                label={t("nodes.tab.restore")}
                columns={columns}
                rows={list}
                rowKey={(j) => j.id}
                onSelect={(j) => void navigate({ to: "/hosts/$hostId/system/restore/$id", params: { hostId, id: j.id } })}
                empty={t("nodes.restore.empty")}
              />
            )}
          </div>
        )}
      </ResourceView>

      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) resetForm();
        }}
      >
        <DialogContent
          title={t("nodes.restore.create")}
          description={t("nodes.restore.createDesc")}
          width="lg"
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                {t("dialog.cancel")}
              </Button>
              <ActionButton op="node.restore.create" variant="primary" onRun={() => void createJob.run()}>
                {t("nodes.restore.create")}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <ResourceView resource={nodes}>
              {(list) => {
                const opts = list.map((n) => ({ value: n.id, label: (n.name || n.id) + " (" + n.id + ")" }));
                return (
                  <>
                    <Select label={t("nodes.restore.source")} value={sourceId} onValueChange={setSourceId} options={opts} placeholder={t("nodes.sync.pickNode")} />
                    <Select label={t("nodes.restore.target")} value={targetId} onValueChange={setTargetId} options={opts} placeholder={t("nodes.sync.pickNode")} />
                  </>
                );
              }}
            </ResourceView>
            <TextField label={t("nodes.restore.service")} mono value={serviceName} onChange={(e) => setServiceName(e.target.value)} />
            <TextField label={t("nodes.restore.archive")} mono value={archive} onChange={(e) => setArchive(e.target.value)} />
            <TextField label={t("nodes.restore.sha")} mono value={sha} onChange={(e) => setSha(e.target.value)} />

            <fieldset className="flex flex-col gap-3">
              <legend className="type-label text-fg">{t("nodes.restore.remaps")}</legend>
              <p className="text-xs text-fg-tertiary">{t("nodes.restore.remapsHint")}</p>
              {remaps.map((r, i) => {
                const local = remapIssues.filter((x) => x.index === i + 1);
                return (
                  <div key={i} className="rounded-md border border-line-subtle bg-inset p-3">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-fg">{t("nodes.restore.remapN", { n: i + 1 })}</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Trash2 aria-hidden className="size-3.5" />}
                        disabled={remaps.length <= 1}
                        onClick={() => {
                          setRemaps((prev) => prev.filter((_, j) => j !== i));
                          setRemapIssues([]);
                        }}
                      >
                        <span className="sr-only">{t("nodes.restore.removeRemap")}</span>
                      </Button>
                    </div>
                    <div className="grid grid-cols-1 gap-3 compact:grid-cols-2">
                      <TextField label={t("nodes.restore.runAsUser")} value={r.run_as_user} onChange={(e) => patchRemap(i, { run_as_user: e.target.value })} />
                      <TextField label={t("nodes.restore.runAsGroup")} value={r.run_as_group} onChange={(e) => patchRemap(i, { run_as_group: e.target.value })} />
                      <TextField label={t("nodes.restore.pathFrom")} mono value={r.path_from} onChange={(e) => patchRemap(i, { path_from: e.target.value })} />
                      <TextField
                        label={t("nodes.restore.pathTo")}
                        mono
                        value={r.path_to}
                        onChange={(e) => patchRemap(i, { path_to: e.target.value })}
                        error={(() => { const issue = local.find((x) => x.message.includes("path")); return issue ? localizeRemapIssue(t, issue.message) : undefined; })()}
                      />
                      <TextField label={t("nodes.restore.portFrom")} type="number" value={r.port_from} onChange={(e) => patchRemap(i, { port_from: e.target.value })} />
                      <TextField
                        label={t("nodes.restore.portTo")}
                        type="number"
                        value={r.port_to}
                        onChange={(e) => patchRemap(i, { port_to: e.target.value })}
                        error={(() => { const issue = local.find((x) => x.message.includes("port")); return issue ? localizeRemapIssue(t, issue.message) : undefined; })()}
                      />
                    </div>
                  </div>
                );
              })}
              <div>
                <Button size="sm" icon={<Plus aria-hidden className="size-3.5" />} onClick={() => setRemaps((prev) => [...prev, emptyRemap()])}>
                  {t("nodes.restore.addRemap")}
                </Button>
              </div>
              {(() => { const issue = remapIssues.find((x) => x.index === 0); return issue ? (
                <p className="text-sm text-state-danger">{localizeRemapIssue(t, issue.message)}</p>
              ) : null; })()}
            </fieldset>
          </div>
        </DialogContent>
      </Dialog>
    </PageScaffold>
  );
}

function localizeRemapIssue(t: (key: import("../../i18n/locale").MessageKey, vars?: Record<string, string | number>) => string, message: string): string {
  switch (message) {
    case "at least one remap required":
      return t("nodes.restore.errNeedRemap");
    case "run_as_user required in remaps":
      return t("nodes.restore.errUser");
    case "run_as_group required in remaps":
      return t("nodes.restore.errGroup");
    case "path_to required when path_from set":
      return t("nodes.restore.errPathTo");
    case "path_from required when path_to set":
      return t("nodes.restore.errPathFrom");
    case "port_to required when port_from set":
      return t("nodes.restore.errPortTo");
    case "port_from required when port_to set":
      return t("nodes.restore.errPortFrom");
    default:
      return message;
  }
}
