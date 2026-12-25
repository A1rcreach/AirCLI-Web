import { ArrowLeft, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { Badge } from "../../components/base/Badge";
import { ActionButton } from "../../components/composite/ActionButton";
import { Fields } from "../../components/composite/Fields";
import { ResourceView } from "../../components/composite/ResourceView";
import { useDomainQuery, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { useFleetSource } from "../fleet/public";
import { AppLink, useCurrentHostId } from "../../routing";
import { PageScaffold } from "../../layout/PageScaffold";
import { JobPhaseBadge, TargetPhaseBadge } from "./labels";
import { jobPollInterval, jobReallySucceeded, restoreReadyToConfirm } from "./model";
import { unixSeconds } from "../../primitive/time";
import { useServicesSource } from "../services/public";

/** /nodes/restore/$id：恢复任务详情；本机即目标（Hub 已启用且 Hub 状态的本机节点编号等于目标节点编号）且目标已暂存时可在本机确认恢复（成功后保持停止）。 */
export function RestoreJobDetail({ id }: { id: string }) {
  const { t, format } = useI18n();
  const hostId = useCurrentHostId();
  const { syncRestore: source } = useSources();
  const fleet = useFleetSource();
  const services = useServicesSource();
  const cancelRestore = useActionMutation({
    mutationFn: () => source.cancelRestore(id),
    success: () => t("nodes.job.cancelled"),
    invalidate: [queryKeys.hub.syncRestore.restoreJob(id), queryKeys.hub.syncRestore.restoreJobs],
  });
  const confirmRestore = useActionMutation({
    mutationFn: (j: { serviceName: string; archive: string }) => services.restore(j.serviceName, j.archive, []),
    success: () => t("nodes.restore.confirmed"),
    invalidate: [queryKeys.hub.syncRestore.restoreJob(id), queryKeys.hub.syncRestore.restoreJobs],
  });
  const job = useDomainQuery(queryKeys.hub.syncRestore.restoreJob(id), (signal) => source.showRestore(id, signal), { refetchInterval: jobPollInterval });
  const hub = useDomainQuery(queryKeys.hub.fleet.hubStatus, (signal) => fleet.hubStatus(signal));

  return (
    <PageScaffold
      title={t("nodes.restore.detailTitle")}
      description={t("nodes.restore.detailDesc")}
      regionLabel={t("nodes.restore.detailTitle")}
      actions={
        <div className="flex items-center gap-2">
          <AppLink to="/hosts/$hostId/restore" params={{ hostId }} className="inline-flex items-center gap-1 text-sm text-fg-secondary hover:text-fg">
            <ArrowLeft aria-hidden className="size-3.5" />
            {t("nodes.restore.back")}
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
          const ready = restoreReadyToConfirm(j.phase, j.targetResults);
          const stagedWithError = j.targetResults.some((tr) => tr.phase === "staged" && tr.error);
          const cancelled = j.phase === "cancelled";
          return (
            <div className="flex flex-col gap-5">
              <Card as="section">
                <CardHeader
                  title={
                    <span className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-sm">{j.id}</span>
                      <JobPhaseBadge phase={j.phase} />
                      {cancelled ? (
                        <span className="text-xs text-fg-tertiary">{t("nodes.restore.statusCancelled")}</span>
                      ) : ok ? (
                        <span className="text-xs text-state-success">{t("nodes.restore.statusApplied")}</span>
                      ) : ready ? (
                        <Badge tone="info">{t("nodes.restore.statusAwaiting")}</Badge>
                      ) : j.phase === "succeeded" ? (
                        <span className="text-xs text-state-warning">{t("nodes.job.notFullyApplied")}</span>
                      ) : null}
                    </span>
                  }
                  actions={
                    j.phase === "succeeded" || j.phase === "failed" || j.phase === "cancelled" ? null : (
                      <ActionButton
                        op="node.restore.cancel"
                        resource={j.id}
                        variant="danger"
                        question={t("nodes.job.cancelQuestion")}
                        onRun={() => void cancelRestore.run()}
                      >
                        {t("nodes.job.cancel")}
                      </ActionButton>
                    )
                  }
                />
                <CardBody>
                  {ready ? (
                    <p className="mb-3 rounded-md border border-accent/20 bg-accent/5 px-3 py-2 text-sm text-fg-secondary">
                      {t("nodes.restore.stagedBanner")}
                    </p>
                  ) : null}
                  {ok ? (
                    <p className="mb-3 rounded-md border border-state-success/20 bg-state-success/5 px-3 py-2 text-sm text-state-success">
                      {t("nodes.restore.appliedBanner")}
                    </p>
                  ) : null}
                  <Fields
                    items={[
                      [t("nodes.restore.source"), j.sourceNodeId, { mono: true }],
                      [t("nodes.restore.target"), j.targetNodeId, { mono: true }],
                      [t("nodes.restore.service"), j.serviceName, { mono: true }],
                      [t("nodes.restore.archive"), j.archive, { mono: true }],
                      [t("nodes.restore.sha"), j.contentSha256, { mono: true }],
                      [t("nodes.job.created"), j.createdAt ? format.dateTime(unixSeconds(j.createdAt)) + " · " + j.createdBy : "—"],
                      [t("nodes.job.updated"), j.updatedAt ? format.dateTime(unixSeconds(j.updatedAt)) : "—"],
                      ...(j.error ? [[t("nodes.job.error"), <span key="e" className="text-state-danger">{j.error}</span>] as const] : []),
                    ]}
                  />
                  {j.remaps.length ? (
                    <div className="mt-4">
                      <p className="type-label mb-2 text-fg">{t("nodes.restore.remaps")}</p>
                      <ul className="flex flex-col gap-2">
                        {j.remaps.map((r, i) => (
                          <li key={i} className="rounded-md border border-line-subtle bg-inset px-3 py-2 font-mono text-2xs text-fg-secondary">
                            {t("nodes.restore.runAsUser")} {r.run_as_user || "—"} · {t("nodes.restore.runAsGroup")} {r.run_as_group || "—"} · {r.path_from || "—"} → {r.path_to || "—"} · :{r.port_from}→:{r.port_to}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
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
                        <li key={tr.nodeId} className="flex flex-col gap-1 rounded-md border border-line-subtle bg-inset px-3 py-2">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="font-mono text-xs">{tr.nodeId}</span>
                            <TargetPhaseBadge phase={tr.phase} />
                            {tr.phase === "staged" ? (
                              <span className="text-2xs text-fg-tertiary">{t("nodes.restore.targetStagedHint")}</span>
                            ) : null}
                            {tr.phase === "applied" ? (
                              <span className="text-2xs text-state-success">{t("nodes.restore.targetAppliedHint")}</span>
                            ) : null}
                          </div>
                          {tr.error ? (
                            <div className="flex flex-col gap-1">
                              <span className="text-xs text-state-danger">{tr.error}</span>
                              {tr.phase === "staged" ? (
                                <span className="text-xs text-state-warning">{t("nodes.restore.retryHint")}</span>
                              ) : null}
                            </div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  {stagedWithError ? (
                    <p className="mt-3 text-sm text-state-warning">{t("nodes.restore.retryBanner")}</p>
                  ) : null}
                </CardBody>
              </Card>

              {ready ? (
                <Card as="section" className="border-accent/30">
                  <CardHeader title={t("nodes.restore.confirmTitle")} />
                  <CardBody className="flex flex-col gap-3">
                    <p className="text-sm text-fg-secondary">{t("nodes.restore.confirmDesc")}</p>
                    <p className="text-xs text-state-warning">{t("nodes.restore.confirmStopped")}</p>
                    {stagedWithError ? <p className="text-sm text-state-warning">{t("nodes.restore.retryHint")}</p> : null}
                    <ResourceView resource={hub}>
                      {(h) => {
                        const localIsTarget = h.mode === "on" && Boolean(h.nodeId) && h.nodeId === j.targetNodeId;
                        if (localIsTarget) {
                          return (
                            <ActionButton
                              op="service.restore"
                              resource={j.serviceName}
                              variant="primary"
                              subject={j.serviceName}
                              question={t("nodes.restore.confirmQuestion", { name: j.serviceName, archive: j.archive })}
                              onRun={() =>
                                void confirmRestore.run(j)
                              }
                            >
                              {t("nodes.restore.confirm")}
                            </ActionButton>
                          );
                        }
                        return (
                          <div className="rounded-md border border-line-subtle bg-inset p-3 text-sm text-fg-secondary">
                            <div className="mb-2">
                              <Badge tone="info">{t("nodes.restore.onTarget")}</Badge>
                            </div>
                            <p className="mt-2">{t("nodes.restore.onTargetHint", { node: j.targetNodeId, name: j.serviceName, archive: j.archive })}</p>
                            <pre className="mt-2 overflow-auto font-mono text-2xs">airctl service restore {j.serviceName} --archive {j.archive}</pre>
                          </div>
                        );
                      }}
                    </ResourceView>
                  </CardBody>
                </Card>
              ) : null}
            </div>
          );
        }}
      </ResourceView>
    </PageScaffold>
  );
}
