import * as m from "motion/react-m";
import { EmptyState } from "../../components/composite/EmptyState";
import { useState } from "react";
import { Plus, RefreshCw, RefreshCcw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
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
import { jobReallySucceeded } from "./model";
import type { SyncJob } from "./source";

/** /nodes/sync：同步任务列表与创建。 */
export function SyncJobsPage() {
  const { t, format } = useI18n();
  const source = useSources().nodes;
  const now = useNow();
  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const jobs = useDomainQuery(queryKeys.hub.nodes.syncJobs, (signal) => source.listSync(signal));
  const nodes = useDomainQuery(queryKeys.hub.nodes.list, (signal) => source.list(signal));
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
        <AppLink to="/hosts/$hostId/system/sync/$id" params={{ hostId, id: j.id }} className="font-mono text-xs text-accent-fg hover:underline">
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
          <HairlineMeter
            className="max-w-20"
            size="xs"
            value={j.phase === "succeeded" ? 100 : j.phase === "running" ? 55 : j.phase === "pending" ? 18 : j.phase === "failed" ? 100 : 0}
            tone={j.phase === "succeeded" ? "success" : j.phase === "failed" ? "danger" : j.phase === "running" ? "accent" : "warning"}
          />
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
    void navigate({ to: "/hosts/$hostId/system/sync/$id", params: { hostId, id: job.id } });
  };
  const createJob = useActionMutation({
    mutationFn: create,
    success: () => t("nodes.sync.created"),
    invalidate: [queryKeys.hub.nodes.syncJobs],
  });

  return (
    <PageScaffold
      title={t("host.tab.sync")}
      description={t("nodes.sync.listHint")}
      eyebrow={t("nav.host.system")}
      regionLabel={t("host.tab.sync")}
      tabs={
        <TabLinks
          variant="underline"
          label={t("nav.host.system")}
          tabs={[
            { key: "info", label: t("host.tab.systemInfo"), to: "/hosts/$hostId/system", params: { hostId }, current: false },
            { key: "sync", label: t("host.tab.sync"), to: "/hosts/$hostId/system/sync", params: { hostId }, current: true },
            { key: "restore", label: t("host.tab.restore"), to: "/hosts/$hostId/system/restore", params: { hostId }, current: false },
          ]}
        />
      }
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
            <m.section
              aria-label={t("nodes.tab.sync")}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={SPRING_SNAPPY}
              className="grid grid-cols-2 gap-2.5 narrow:grid-cols-4"
            >
              <KpiTile label={t("nodes.tab.sync")} value={list.length} icon="sync" iconTinted />
              <KpiTile
                label={t("nodes.job.phase")}
                value={list.filter((j) => j.phase === "running" || j.phase === "pending").length}
                tone="accent"
                icon="uptime"
                iconTinted
              />
              <KpiTile
                label={t("nodes.job.succeeded")}
                value={list.filter((j) => j.phase === "succeeded").length}
                tone="success"
                icon="hosts"
                iconTinted
                meter={list.length > 0 ? { value: (list.filter((j) => j.phase === "succeeded").length / list.length) * 100, tone: "success" } : undefined}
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
                <MetricIcon kind="sync" tinted size="sm" />
                <div>
                  <h2 className="type-title text-fg">{t("nodes.tab.sync")}</h2>
                  <p className="mt-0.5 text-sm text-fg-secondary">{t("nodes.sync.listHint")}</p>
                </div>
              </div>
              <span className="font-mono text-xs text-fg-tertiary">{t("nodes.sync.count", { n: list.length })}</span>
            </div>
            {list.length === 0 ? (
              <EmptyState icon={<RefreshCcw className="size-5" />} title={t("nodes.sync.empty")} description={t("nodes.sync.emptyHint")} />
            ) : (
              <DataTable
                label={t("nodes.tab.sync")}
                columns={columns}
                rows={list}
                rowKey={(j) => j.id}
                onSelect={(j) => void navigate({ to: "/hosts/$hostId/system/sync/$id", params: { hostId, id: j.id } })}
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
              <ActionButton op="node.sync.create" variant="primary" onRun={() => void createJob.run()}>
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
    </PageScaffold>
  );
}
