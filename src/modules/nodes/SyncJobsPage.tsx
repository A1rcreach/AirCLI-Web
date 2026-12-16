import { useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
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
import { jobReallySucceeded } from "./model";
import { useNodesSource } from "./nodes-source-context";
import type { SyncJob } from "./source";

/** /nodes/sync：同步任务列表与创建。 */
export function SyncJobsPage() {
  const { t, format } = useI18n();
  const source = useNodesSource();
  const now = useNow();
  const run = useRunAction();
  const { navigate } = useNavigation();
  const jobs = useResource((signal) => source.listSync(signal), [source]);
  const nodes = useResource((signal) => source.list(signal), [source]);
  const [open, setOpen] = useState(false);
  const [sourceId, setSourceId] = useState("");
  const [targets, setTargets] = useState("");
  const [objects, setObjects] = useState("service:web");
  const [conflict, setConflict] = useState<"reject" | "source_wins">("reject");

  const columns: Column<SyncJob>[] = [
    {
      key: "id",
      header: t("nodes.job.id"),
      cell: (j) => (
        <AppLink to="/nodes/sync/$id" params={{ id: j.id }} className="font-mono text-xs text-accent-fg hover:underline">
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
    { key: "src", header: t("nodes.sync.source"), cell: (j) => <span className="font-mono text-xs">{j.sourceNodeId}</span> },
    { key: "tg", header: t("nodes.sync.targets"), cell: (j) => <span className="font-mono text-2xs text-fg-secondary">{j.targets.join(", ") || "—"}</span> },
    { key: "obj", header: t("nodes.sync.objects"), cell: (j) => <span className="font-mono text-2xs text-fg-secondary">{j.objects.map((o) => o.kind + ":" + o.name).join(", ") || "—"}</span> },
    { key: "upd", header: t("nodes.job.updated"), cell: (j) => (j.updatedAt ? (format.prefs.relative ? format.relative(j.updatedAt, now) : format.dateTime(j.updatedAt)) : "—") },
  ];

  const create = async () => {
    const objs = objects
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const i = s.indexOf(":");
        return i > 0 ? { kind: s.slice(0, i), name: s.slice(i + 1) } : { kind: "service", name: s };
      });
    const job = await source.createSync({
      sourceNodeId: sourceId.trim(),
      targets: targets.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean),
      objects: objs,
      conflict,
    });
    setOpen(false);
    jobs.reload();
    void navigate({ to: "/nodes/sync/$id", params: { id: job.id } });
  };

  return (
    <NodesScaffold
      section="sync"
      actions={
        <div className="flex gap-2">
          <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={jobs.reload}>
            {t("common.refresh")}
          </Button>
          <Button variant="primary" icon={<Plus aria-hidden className="size-3.5" />} onClick={() => setOpen(true)}>
            {t("nodes.sync.create")}
          </Button>
        </div>
      }
    >
      <ResourceView resource={jobs}>
        {(list) => (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="type-title text-fg">{t("nodes.tab.sync")}</h2>
                <p className="mt-1 text-sm text-fg-secondary">{t("nodes.sync.listHint")}</p>
              </div>
              <span className="text-xs text-fg-tertiary">{t("nodes.sync.count", { n: list.length })}</span>
            </div>
            {list.length === 0 ? (
              <Card className="border-dashed">
                <CardBody className="flex flex-col items-start gap-2 py-8">
                  <p className="text-sm font-medium text-fg">{t("nodes.sync.empty")}</p>
                  <p className="max-w-lg text-sm text-fg-secondary">{t("nodes.sync.emptyHint")}</p>
                </CardBody>
              </Card>
            ) : (
              <DataTable
                label={t("nodes.tab.sync")}
                columns={columns}
                rows={list}
                rowKey={(j) => j.id}
                onSelect={(j) => void navigate({ to: "/nodes/sync/$id", params: { id: j.id } })}
                empty={t("nodes.sync.empty")}
              />
            )}
          </div>
        )}
      </ResourceView>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={t("nodes.sync.create")}
          description={t("nodes.sync.createDesc")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                {t("dialog.cancel")}
              </Button>
              <ActionButton op="node.sync.create" variant="primary" onRun={() => void run(create, t("nodes.sync.created"))}>
                {t("nodes.sync.create")}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <ResourceView resource={nodes}>
              {(list) => (
                <Select
                  label={t("nodes.sync.source")}
                  value={sourceId}
                  onValueChange={setSourceId}
                  placeholder={t("nodes.sync.pickNode")}
                  options={list.map((n) => ({ value: n.id, label: (n.name || n.id) + " (" + n.id + ")" }))}
                />
              )}
            </ResourceView>
            <TextField label={t("nodes.sync.targets")} value={targets} onChange={(e) => setTargets(e.target.value)} description={t("nodes.sync.targetsHint")} mono />
            <TextField label={t("nodes.sync.objects")} value={objects} onChange={(e) => setObjects(e.target.value)} description={t("nodes.sync.objectsHint")} mono />
            <Select
              label={t("nodes.sync.conflict")}
              value={conflict}
              onValueChange={(v) => setConflict(v as "reject" | "source_wins")}
              options={[
                { value: "reject", label: t("nodes.sync.conflictReject") },
                { value: "source_wins", label: t("nodes.sync.conflictSourceWins") },
              ]}
            />
          </div>
        </DialogContent>
      </Dialog>
    </NodesScaffold>
  );
}
