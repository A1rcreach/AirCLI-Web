import { ArrowLeft, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { ActionButton } from "../../components/composite/ActionButton";
import { Fields } from "../../components/composite/Fields";
import { ResourceView } from "../../components/composite/ResourceView";
import { useDomainQuery, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { AppLink, useCurrentHostId } from "../../routing";
import { PageScaffold } from "../../layout/PageScaffold";
import { JobPhaseBadge, TargetPhaseBadge } from "./labels";
import { jobPollInterval, jobReallySucceeded } from "./model";
import { unixSeconds } from "../../primitive/time";

/** /nodes/sync/$id：同步任务详情；成功仅当各目标 applied。 */
export function SyncJobDetail({ id }: { id: string }) {
  const { t, format } = useI18n();
  const hostId = useCurrentHostId();
  const source = useSources().nodes;
  const cancelSync = useActionMutation({
    mutationFn: () => source.cancelSync(id),
    success: () => t("nodes.job.cancelled"),
    invalidate: [queryKeys.hub.nodes.syncJob(id), queryKeys.hub.nodes.syncJobs],
  });
  const job = useDomainQuery(queryKeys.hub.nodes.syncJob(id), (signal) => source.showSync(id, signal), { refetchInterval: jobPollInterval });

  return (
    <PageScaffold
      title={t("nodes.sync.detailTitle")}
      description={t("nodes.sync.detailDesc")}
      eyebrow={t("nav.host.group.system")}
      regionLabel={t("nodes.sync.detailTitle")}
      actions={
        <div className="flex items-center gap-2">
          <AppLink to="/hosts/$hostId/sync" params={{ hostId }} className="inline-flex items-center gap-1 text-sm text-fg-secondary hover:text-fg">
            <ArrowLeft aria-hidden className="size-3.5" />
            {t("nodes.sync.back")}
          </AppLink>
          <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={job.reload}>
            {t("common.refresh")}
          </Button>
        </div>
      }
    >
      <ResourceView resource={job}>
        {(j) => {
          const ok = jobReallySucceeded(j.phase, j.targetResults);
          return (
            <div className="flex flex-col gap-5">
              <Card as="section">
                <CardHeader
                  title={
                    <span className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-sm">{j.id}</span>
                      <JobPhaseBadge phase={j.phase} />
                      {ok ? <span className="text-xs text-state-success">{t("nodes.job.appliedOk")}</span> : j.phase === "succeeded" ? <span className="text-xs text-state-warning">{t("nodes.job.notFullyApplied")}</span> : null}
                    </span>
                  }
                  actions={
                    j.phase === "succeeded" || j.phase === "failed" || j.phase === "cancelled" ? null : (
                      <ActionButton
                        op="node.sync.cancel"
                        resource={j.id}
                        variant="danger"
                        question={t("nodes.job.cancelQuestion")}
                        onRun={() => void cancelSync.run()}
                      >
                        {t("nodes.job.cancel")}
                      </ActionButton>
                    )
                  }
                />
                <CardBody>
                  <Fields
                    items={[
                      [t("nodes.sync.source"), j.sourceNodeId, { mono: true }],
                      [t("nodes.sync.targets"), j.targets.join(", "), { mono: true }],
                      [t("nodes.sync.objects"), j.objects.map((o) => o.kind + ":" + o.name).join(", "), { mono: true }],
                      [t("nodes.sync.conflict"), j.conflict],
                      [t("nodes.job.payload"), j.payloadSha256 || "—", { mono: true }],
                      [t("nodes.job.created"), j.createdAt ? format.dateTime(unixSeconds(j.createdAt)) + " · " + j.createdBy : "—"],
                      [t("nodes.job.updated"), j.updatedAt ? format.dateTime(unixSeconds(j.updatedAt)) : "—"],
                      ...(j.error ? [[t("nodes.job.error"), <span key="e" className="text-state-danger">{j.error}</span>] as const] : []),
                    ]}
                  />
                  {j.phase === "succeeded" && !ok ? <p className="mt-3 text-sm text-state-warning">{t("nodes.job.hubOnlyWarn")}</p> : null}
                </CardBody>
              </Card>
              <Card as="section">
                <CardHeader title={t("nodes.job.targets")} />
                <CardBody>
                  {j.targetResults.length === 0 ? (
                    <p className="text-sm text-fg-tertiary">{t("nodes.job.noTargets")}</p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {j.targetResults.map((tr) => (
                        <li key={tr.nodeId} className="flex flex-wrap items-center gap-3 rounded-md border border-line-subtle bg-inset px-3 py-2">
                          <span className="font-mono text-xs">{tr.nodeId}</span>
                          <TargetPhaseBadge phase={tr.phase} />
                          {tr.error ? <span className="text-xs text-state-danger">{tr.error}</span> : null}
                          {tr.updatedAt ? <span className="text-2xs text-fg-tertiary">{format.dateTime(unixSeconds(tr.updatedAt))}</span> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </CardBody>
              </Card>
            </div>
          );
        }}
      </ResourceView>
    </PageScaffold>
  );
}
