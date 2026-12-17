import { useState } from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { Card, CardBody } from "../../components/base/Card";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { Select } from "../../components/base/Select";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { ResourceView } from "../../components/composite/ResourceView";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { AppLink, useNavigation } from "../../routing";
import { NodesScaffold } from "./NodesScaffold";
import { JobPhaseBadge } from "./labels";
import { jobReallySucceeded, restoreReadyToConfirm } from "./model";
import { useNodesSource } from "./nodes-source-context";
import type { RestoreJob } from "./source";
import { draftsToRemaps, emptyRemap, validateRemaps, type RemapDraft } from "./remaps";

/** /nodes/restore：异地恢复任务列表与创建（remaps 为数组，可多组）。 */
export function RestoreJobsPage() {
  const { t, format } = useI18n();
  const source = useNodesSource();
  const now = useNow();
  const run = useRunAction();
  const { navigate } = useNavigation();
  const jobs = useResource((signal) => source.listRestore(signal), [source]);
  const nodes = useResource((signal) => source.list(signal), [source]);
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
        <AppLink to="/nodes/restore/$id" params={{ id: j.id }} className="font-mono text-xs text-accent-fg hover:underline">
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
    jobs.reload();
    void navigate({ to: "/nodes/restore/$id", params: { id: job.id } });
  };

  return (
    <NodesScaffold
      section="restore"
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
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="type-title text-fg">{t("nodes.tab.restore")}</h2>
                <p className="mt-1 text-sm text-fg-secondary">{t("nodes.restore.listHint")}</p>
              </div>
              <span className="text-xs text-fg-tertiary">{t("nodes.restore.count", { n: list.length })}</span>
            </div>
            {list.length === 0 ? (
              <Card className="border-dashed">
                <CardBody className="flex flex-col items-start gap-2 py-8">
                  <p className="text-sm font-medium text-fg">{t("nodes.restore.empty")}</p>
                  <p className="max-w-lg text-sm text-fg-secondary">{t("nodes.restore.emptyHint")}</p>
                </CardBody>
              </Card>
            ) : (
              <DataTable
                label={t("nodes.tab.restore")}
                columns={columns}
                rows={list}
                rowKey={(j) => j.id}
                onSelect={(j) => void navigate({ to: "/nodes/restore/$id", params: { id: j.id } })}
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
              <ActionButton op="node.restore.create" variant="primary" onRun={() => void run(create, t("nodes.restore.created"))}>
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
    </NodesScaffold>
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
