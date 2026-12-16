import { useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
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
import { jobReallySucceeded } from "./model";
import { useNodesSource } from "./nodes-source-context";
import type { RestoreJob } from "./source";
import type { NodeRestoreRemap } from "../../contract/contract";

/** /nodes/restore：异地恢复任务列表与创建（remaps 必填）。 */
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
  const [runAsUser, setRunAsUser] = useState("");
  const [runAsGroup, setRunAsGroup] = useState("");
  const [pathFrom, setPathFrom] = useState("");
  const [pathTo, setPathTo] = useState("");
  const [portFrom, setPortFrom] = useState("0");
  const [portTo, setPortTo] = useState("0");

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
      cell: (j) => (
        <span className="flex flex-wrap items-center gap-2">
          <JobPhaseBadge phase={j.phase} />
          {jobReallySucceeded(j.phase, j.targetResults) ? null : j.phase === "succeeded" ? (
            <span className="text-2xs text-state-warning">{t("nodes.job.notFullyApplied")}</span>
          ) : null}
        </span>
      ),
    },
    { key: "svc", header: t("nodes.restore.service"), cell: (j) => <span className="font-mono text-xs">{j.serviceName}</span> },
    { key: "path", header: t("nodes.restore.path"), cell: (j) => <span className="font-mono text-2xs">{j.sourceNodeId} → {j.targetNodeId}</span> },
    { key: "upd", header: t("nodes.job.updated"), cell: (j) => (j.updatedAt ? (format.prefs.relative ? format.relative(j.updatedAt, now) : format.dateTime(j.updatedAt)) : "—") },
  ];

  const create = async () => {
    const remaps: NodeRestoreRemap[] = [
      {
        run_as_user: runAsUser.trim(),
        run_as_group: runAsGroup.trim(),
        path_from: pathFrom.trim(),
        path_to: pathTo.trim(),
        port_from: Number(portFrom) || 0,
        port_to: Number(portTo) || 0,
      },
    ];
    const job = await source.createRestore({
      sourceNodeId: sourceId.trim(),
      targetNodeId: targetId.trim(),
      serviceName: serviceName.trim(),
      archive: archive.trim(),
      contentSha256: sha.trim(),
      remaps,
    });
    setOpen(false);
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
          <Button variant="primary" icon={<Plus aria-hidden className="size-3.5" />} onClick={() => setOpen(true)}>
            {t("nodes.restore.create")}
          </Button>
        </div>
      }
    >
      <p className="mb-4 text-sm text-fg-secondary">{t("nodes.restore.listHint")}</p>
      <ResourceView resource={jobs}>
        {(list) => (
          <DataTable
            label={t("nodes.tab.restore")}
            columns={columns}
            rows={list}
            rowKey={(j) => j.id}
            onSelect={(j) => void navigate({ to: "/nodes/restore/$id", params: { id: j.id } })}
            empty={t("nodes.restore.empty")}
          />
        )}
      </ResourceView>

      <Dialog open={open} onOpenChange={setOpen}>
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
            <p className="type-label text-fg">{t("nodes.restore.remaps")}</p>
            <div className="grid grid-cols-1 gap-3 compact:grid-cols-2">
              <TextField label={t("nodes.restore.runAsUser")} value={runAsUser} onChange={(e) => setRunAsUser(e.target.value)} />
              <TextField label={t("nodes.restore.runAsGroup")} value={runAsGroup} onChange={(e) => setRunAsGroup(e.target.value)} />
              <TextField label={t("nodes.restore.pathFrom")} mono value={pathFrom} onChange={(e) => setPathFrom(e.target.value)} />
              <TextField label={t("nodes.restore.pathTo")} mono value={pathTo} onChange={(e) => setPathTo(e.target.value)} />
              <TextField label={t("nodes.restore.portFrom")} type="number" value={portFrom} onChange={(e) => setPortFrom(e.target.value)} />
              <TextField label={t("nodes.restore.portTo")} type="number" value={portTo} onChange={(e) => setPortTo(e.target.value)} />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </NodesScaffold>
  );
}
