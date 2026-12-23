import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FilePenLine, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { useDomainQuery, useNodeTelemetry, queryKeys, useActionMutation } from "../../api";
import { useAvailability } from "../../access";
import { useSources } from "../../app/sources-context";
import { JitNodePanel } from "../jit/public";
import { KpiGridSkeleton, ListSkeleton, TelemetryChartGroupSkeleton } from "../../primitive/loading";
import { useStaggerEntrance } from "../../motion";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { Badge } from "../../components/base/Badge";
import { ActionButton } from "../../components/composite/ActionButton";
import { Fields } from "../../components/composite/Fields";
import { FingerprintText } from "../../components/composite/FingerprintText";
import { ResourceView } from "../../components/composite/ResourceView";
import { OsBadge, RegionBadge } from "../../components/visual";
import { resolveHostMeta } from "../../primitive/host-meta";
import { useNow } from "../../primitive/time";
import { LOCAL_HOST_ID, useNavigation } from "../../routing";
import { PageScaffold } from "../../layout/PageScaffold";
import { InventoryList } from "./InventoryList";
import { NodeStatusBadge } from "./labels";
import { asNodeStatus, staleHint } from "./model";
import { NodeEditDialog } from "./NodeEditDialog";
import { DesiredDialog } from "./DesiredDialog";
import { NodeCockpitHero } from "./NodeCockpitHero";
import { NodeTelemetryBento } from "./NodeTelemetryBento";
import { NodeDetailPanels } from "./NodeDetailPanels";
import { NodeCapabilitiesPanel } from "./NodeCapabilitiesPanel";
import { NodeTopProcessesPanel } from "./NodeTopProcessesPanel";
import type { NodeDetail as NodeDetailData, NodeRecord } from "./source";
import { pct } from "./node-telemetry-format";

export function NodeDetail({ id }: { id: string }) {
  const { t, format, locale } = useI18n();
  const mapLocale = locale === "en" ? "en" : "zh";
  const source = useSources().nodes;
  const now = useNow();
  const { navigate } = useNavigation();
  const queryClient = useQueryClient();
  // 从首页已拉取的节点列表缓存秒出首帧主机概要，避免点击卡片进入 /hosts/local 时闪出一帧骨架屏
  const detail = useDomainQuery<NodeDetailData>(
    queryKeys.hub.nodes.detail(id),
    (signal) => source.show(id, signal),
    {
      placeholderData: (prev) => {
        if (prev) return prev;
        const cachedList = queryClient.getQueryData<readonly NodeRecord[]>(queryKeys.hub.nodes.list);
        if (!cachedList?.length) return undefined;
        const matched =
          cachedList.find((item) => item.id === id) ??
          (id === LOCAL_HOST_ID && cachedList.length === 1 ? cachedList[0] : undefined);
        return matched ? { node: matched, inventoryJson: "" } : undefined;
      },
    },
  );
  const resolvedNodeId = detail.status === "success" ? detail.data.node.id : id;
  const leaveNode = useActionMutation({
    mutationFn: () => source.leave(resolvedNodeId),
    success: () => t("nodes.danger.left"),
    invalidate: [queryKeys.hub.nodes.all],
    onSuccess: () => void navigate({ to: "/overview" }),
  });
  const revokeNode = useActionMutation({
    mutationFn: () => source.revoke(resolvedNodeId),
    success: () => t("nodes.danger.revoked"),
    invalidate: [queryKeys.hub.nodes.all],
  });
  const desiredSubmitAvail = useAvailability("node.desired.submit");
  const [editing, setEditing] = useState(false);
  const [desiredOpen, setDesiredOpen] = useState(false);
  const [windowMinutes, setWindowMinutes] = useState(15);
  const telemetry = useNodeTelemetry(resolvedNodeId, windowMinutes);
  const cockpitRef = useRef<HTMLDivElement>(null);
  useStaggerEntrance(cockpitRef, { selector: "[data-cockpit-stage]", y: 14, stagger: 0.08 }, [id, detail.status]);

  const reload = () => {
    detail.reload();
  };

  return (
    <ResourceView
      resource={detail}
      skeleton={
        <PageScaffold
          title={t("nodes.detail.title")}
          description={t("nodes.detail.desc")}
          eyebrow={t("nav.host.overview")}
          regionLabel={t("nodes.detail.title")}
        >
          <div className="flex flex-col gap-5">
            <KpiGridSkeleton count={4} columns={4} label={t("common.loading")} />
            <div className="grid grid-cols-1 gap-5 compact:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] compact:items-start">
              <TelemetryChartGroupSkeleton count={4} />
              <ListSkeleton rows={5} />
            </div>
          </div>
        </PageScaffold>
      }
    >
      {(d) => {
        const n = d.node;
        const isStandaloneLocal = n.id === LOCAL_HOST_ID;
        const status = asNodeStatus(n.status);
        const online = status === "online";
        const offline = status === "offline";
        const title = n.name || n.id;

        const latest = online ? telemetry.latest : undefined;
        const cpuPct = latest?.cpu_percent !== undefined ? Math.max(0, Math.min(100, latest.cpu_percent)) : undefined;
        const memPct = latest?.mem_used_bytes !== undefined && latest?.mem_total_bytes !== undefined ? pct(latest.mem_used_bytes, latest.mem_total_bytes) : undefined;
        const diskPct = latest?.disk_used_bytes !== undefined && latest?.disk_total_bytes !== undefined ? pct(latest.disk_used_bytes, latest.disk_total_bytes) : undefined;
        const totalTraffic = latest?.net_rx_total_bytes !== undefined && latest?.net_tx_total_bytes !== undefined
          ? latest.net_rx_total_bytes + latest.net_tx_total_bytes
          : undefined;

        const meta = resolveHostMeta({
          id: n.id,
          name: n.name,
          labels: n.labels,
          region: n.labels.region,
          country: n.labels.country,
          os: n.labels.os,
          arch: n.labels.arch,
          capabilities: n.capabilities,
          role: n.labels.role,
        });

        const cpuModelText =
          n.labels.cpu || n.labels.model || n.labels.arch || meta.os.arch || t("nodes.spec.unknown");

        return (
          <PageScaffold
            title={title}
            description={t("nodes.detail.desc")}
            eyebrow={t("nav.host.overview")}
            regionLabel={title}
            meta={
              <div className="flex flex-wrap items-center gap-1.5">
                <NodeStatusBadge status={n.status} />
                {n.labels.role === "spoke" ? <Badge tone="info">{t("nodes.role.spoke")}</Badge> : null}
                {meta.region ? <RegionBadge region={meta.region} locale={mapLocale} /> : null}
                <OsBadge os={meta.os} showArch />
              </div>
            }
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={reload}>
                  {t("common.refresh")}
                </Button>
              </div>
            }
          >
            <div ref={cockpitRef}>
              <NodeCockpitHero
                node={n}
                meta={meta}
                online={online}
                latest={latest}
                cpuPct={cpuPct}
                memPct={memPct}
                diskPct={diskPct}
                totalTraffic={totalTraffic}
                now={now}
              />

              <NodeTelemetryBento
                node={n}
                meta={meta}
                mapLocale={mapLocale}
                online={online}
                latest={latest}
                series={telemetry.series}
                resolution={telemetry.resolution}
                telemetryLoading={telemetry.loading}
                totalTraffic={totalTraffic}
                cpuModelText={cpuModelText}
                now={now}
                windowMinutes={windowMinutes}
                onWindowMinutesChange={setWindowMinutes}
                onEdit={() => setEditing(true)}
              />

              <NodeDetailPanels latest={latest} />
              <NodeCapabilitiesPanel capabilities={latest?.capabilities} />
              <NodeTopProcessesPanel nodeId={n.id} online={online} />

              {/* 3. 身份凭据、库存快照、JIT 与期望/危险区 */}
              <div className={isStandaloneLocal ? "flex flex-col gap-6" : "grid grid-cols-1 gap-6 inspector:grid-cols-[minmax(0,1fr)_340px]"}>
                <div className="stagger flex min-w-0 flex-col gap-6">
                  <Card as="section">
                    <CardHeader
                      title={
                        <span className="flex flex-wrap items-center gap-3">
                          <span className="font-mono text-sm font-medium text-fg-secondary">{n.id}</span>
                          {staleHint(n.status, n.inventoryStale) ? <Badge tone="warning">{t("nodes.inventory.stale")}</Badge> : null}
                        </span>
                      }
                    />
                    <CardBody>
                      <Fields
                        items={[
                          [t("nodes.col.id"), n.id, { mono: true }],
                          [t("nodes.col.cert"), <FingerprintText key="fp" value={n.certFp} />],
                          [t("nodes.col.joined"), n.joinedAt ? format.dateTime(n.joinedAt) : "—"],
                          [
                            t("nodes.col.lastSeen"),
                            n.lastSeen ? format.dateTime(n.lastSeen) + " · " + format.relative(n.lastSeen, now) : "—",
                          ],
                          [
                            t("nodes.col.generation"),
                            String(n.appliedGeneration) +
                              (n.pendingGeneration > n.appliedGeneration ? " → " + n.pendingGeneration : ""),
                          ],
                          [
                            t("nodes.col.capabilities"),
                            n.capabilities.length ? (
                              <span key="caps" className="flex flex-wrap gap-1.5">
                                {n.capabilities.map((c) => (
                                  <Badge key={c} tone="neutral">
                                    {c}
                                  </Badge>
                                ))}
                              </span>
                            ) : (
                              "—"
                            ),
                          ],
                          [
                            t("nodes.edit.labels"),
                            Object.keys(n.labels).length ? (
                              <span key="labels" className="flex flex-wrap gap-1.5">
                                {Object.entries(n.labels).map(([k, v]) => (
                                  <Badge key={k} mono>
                                    {k}={v}
                                  </Badge>
                                ))}
                              </span>
                            ) : (
                              "—"
                            ),
                          ],
                        ]}
                      />
                    </CardBody>
                  </Card>
                  <Card as="section">
                    <CardHeader title={t("nodes.inventory.title")} />
                    <CardBody className="flex flex-col gap-2">
                      {staleHint(n.status, n.inventoryStale) ? (
                        <p className="text-sm text-state-warning">{t("nodes.inventory.staleHint")}</p>
                      ) : null}
                      <p className="text-xs text-fg-tertiary">
                        {n.inventoryAsOf
                          ? t("nodes.inventory.asOf", { when: format.dateTime(n.inventoryAsOf) })
                          : t("nodes.inventory.none")}
                      </p>
                      {d.inventoryJson ? (
                        <InventoryList json={d.inventoryJson} />
                      ) : n.inventoryAsOf ? (
                        <InventoryUnreadable />
                      ) : null}
                    </CardBody>
                  </Card>
                  {!isStandaloneLocal ? <JitNodePanel nodeId={n.id} /> : null}
                </div>
                {!isStandaloneLocal ? (
                  <div className="stagger flex min-w-0 flex-col gap-6 [--motion-stagger-step:90ms]">
                    <Card as="section">
                      <CardHeader
                        title={t("nodes.desired.title")}
                        actions={
                          desiredSubmitAvail.state === "available" ? (
                            <Button size="sm" icon={<FilePenLine aria-hidden className="size-3.5" />} onClick={() => setDesiredOpen(true)}>
                              {t("nodes.desired.edit")}
                            </Button>
                          ) : undefined
                        }
                      />
                      <CardBody>
                        <Fields
                          items={[
                            [t("nodes.desired.applied"), String(n.appliedGeneration), { mono: true }],
                            [
                              t("nodes.desired.pending"),
                              n.pendingGeneration > n.appliedGeneration
                                ? String(n.pendingGeneration)
                                : t("nodes.desired.none"),
                              { mono: n.pendingGeneration > n.appliedGeneration },
                            ],
                          ]}
                        />
                      </CardBody>
                    </Card>
                    <Card as="section" className="border-state-danger/25 bg-(image:--danger-zone-bg)">
                      <CardHeader title={t("nodes.danger.title")} />
                      <CardBody className="flex flex-col divide-y divide-line-subtle p-0">
                        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-fg">{t("nodes.danger.leave")}</p>
                            <p className="mt-0.5 text-xs text-fg-tertiary">{t("nodes.danger.leaveDesc")}</p>
                          </div>
                          <ActionButton
                            op="node.leave"
                            resource={n.id}
                            size="sm"
                            variant="danger"
                            question={t("nodes.danger.leaveQuestion", { name: n.name || n.id })}
                            onRun={() => void leaveNode.run()}
                          >
                            {t("nodes.danger.leave")}
                          </ActionButton>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-fg">{t("nodes.danger.revoke")}</p>
                            <p className="mt-0.5 text-xs text-fg-tertiary">{t("nodes.danger.revokeDesc")}</p>
                          </div>
                          <ActionButton
                            op="node.revoke"
                            resource={n.id}
                            size="sm"
                            variant="danger"
                            subject={n.name || n.id}
                            question={t("nodes.danger.revokeQuestion", { name: n.name || n.id })}
                            onRun={() => void revokeNode.run()}
                          >
                            {t("nodes.danger.revoke")}
                          </ActionButton>
                        </div>
                      </CardBody>
                    </Card>
                  </div>
                ) : null}
                <NodeEditDialog node={n} open={editing} onOpenChange={setEditing} />
                {!isStandaloneLocal ? (
                  <DesiredDialog id={n.id} open={desiredOpen} onOpenChange={setDesiredOpen} offline={offline} />
                ) : null}
              </div>
            </div>
          </PageScaffold>
        );
      }}
    </ResourceView>
  );
}

/** 有快照时间却没有快照内容：同样明确提示无法解析，不留空白 */
function InventoryUnreadable() {
  const { t } = useI18n();
  return (
    <p role="alert" className="text-sm text-state-danger">
      {t("nodes.inventory.unparsable")}
    </p>
  );
}
