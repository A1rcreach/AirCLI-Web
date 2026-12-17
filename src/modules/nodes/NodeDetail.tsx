import { useState } from "react";
import { ArrowLeft, FilePenLine, Pencil, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { Badge } from "../../components/base/Badge";
import { ActionButton } from "../../components/composite/ActionButton";
import { Fields } from "../../components/composite/Fields";
import { FingerprintText } from "../../components/composite/FingerprintText";
import { ResourceView } from "../../components/composite/ResourceView";
import { useRunAction } from "../../components/composite/run-action";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { AppLink, useNavigation } from "../../routing";
import { PageScaffold } from "../../layout/PageScaffold";
import { InventoryList } from "./InventoryList";
import { NodeStatusBadge } from "./labels";
import { asNodeStatus, staleHint } from "./model";
import { useNodesSource } from "./nodes-source-context";
import { NodeEditDialog } from "./NodeEditDialog";
import { DesiredDialog } from "./DesiredDialog";

/**
 * /nodes/$id：主视图只做态势——身份与属性、库存快照（左栏主区），当前签名期望摘要与危险操作（右栏）。
 * 改名与标签、编辑并提交期望是低频写操作，从各自卡片的按钮打开对话框。
 */
export function NodeDetail({ id }: { id: string }) {
  const { t, format } = useI18n();
  const source = useNodesSource();
  const now = useNow();
  const run = useRunAction();
  const { navigate } = useNavigation();
  const detail = useResource((signal) => source.show(id, signal), [source, id]);
  const desired = useResource((signal) => source.getDesired(id, signal), [source, id]);
  const [editing, setEditing] = useState(false);
  const [desiredOpen, setDesiredOpen] = useState(false);

  const reload = () => {
    detail.reload();
    desired.reload();
  };

  return (
    <ResourceView resource={detail} skeleton={
      <PageScaffold title={t("nodes.detail.title")} description={t("nodes.detail.desc")} eyebrow={t("module.nodes")} regionLabel={t("nodes.detail.title")}>
        <div className="h-40 animate-pulse rounded-(--card-radius) bg-hover" />
      </PageScaffold>
    }>
      {(d) => {
        const n = d.node;
        const offline = asNodeStatus(n.status) === "offline";
        const title = n.name || n.id;
        return (
          <PageScaffold
            title={title}
            description={t("nodes.detail.desc")}
            eyebrow={t("module.nodes")}
            regionLabel={title}
            meta={<NodeStatusBadge status={n.status} />}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <AppLink to="/nodes" className="inline-flex h-9 items-center gap-1 rounded-md px-2 text-sm text-fg-secondary hover:bg-hover hover:text-fg narrow:h-8">
                  <ArrowLeft aria-hidden className="size-3.5" />
                  {t("nodes.back")}
                </AppLink>
                <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={reload}>
                  {t("common.refresh")}
                </Button>
              </div>
            }
          >
            <div className="grid grid-cols-1 gap-6 inspector:grid-cols-[minmax(0,1fr)_340px]">
              <div className="stagger flex min-w-0 flex-col gap-6">
                <Card as="section">
                  <CardHeader
                    title={
                      <span className="flex flex-wrap items-center gap-3">
                        <span className="font-medium font-mono text-sm text-fg-secondary">{n.id}</span>
                        {staleHint(n.status, n.inventoryStale) ? <Badge tone="warning">{t("nodes.inventory.stale")}</Badge> : null}
                      </span>
                    }
                    actions={
                      <Button size="sm" icon={<Pencil aria-hidden className="size-3.5" />} onClick={() => setEditing(true)}>
                        {t("nodes.edit.title")}
                      </Button>
                    }
                  />
                  <CardBody>
                    <Fields
                      items={[
                        [t("nodes.col.id"), n.id, { mono: true }],
                        [t("nodes.col.cert"), <FingerprintText key="fp" value={n.certFp} />],
                        [t("nodes.col.joined"), n.joinedAt ? format.dateTime(n.joinedAt) : "—"],
                        [t("nodes.col.lastSeen"), n.lastSeen ? format.dateTime(n.lastSeen) + " · " + format.relative(n.lastSeen, now) : "—"],
                        [t("nodes.col.generation"), String(n.appliedGeneration) + (n.pendingGeneration > n.appliedGeneration ? " → " + n.pendingGeneration : "")],
                        [t("nodes.col.capabilities"), n.capabilities.length ? (
                          <span key="caps" className="flex flex-wrap gap-1.5">
                            {n.capabilities.map((c) => (
                              <Badge key={c} tone="neutral">{c}</Badge>
                            ))}
                          </span>
                        ) : (
                          "—"
                        )],
                        [t("nodes.edit.labels"), Object.keys(n.labels).length ? (
                          <span key="labels" className="flex flex-wrap gap-1.5">
                            {Object.entries(n.labels).map(([k, v]) => (
                              <Badge key={k} mono>{k}={v}</Badge>
                            ))}
                          </span>
                        ) : (
                          "—"
                        )],
                      ]}
                    />
                  </CardBody>
                </Card>
                <Card as="section">
                  <CardHeader title={t("nodes.inventory.title")} />
                  <CardBody className="flex flex-col gap-2">
                    {staleHint(n.status, n.inventoryStale) ? <p className="text-sm text-state-warning">{t("nodes.inventory.staleHint")}</p> : null}
                    <p className="text-xs text-fg-tertiary">
                      {n.inventoryAsOf ? t("nodes.inventory.asOf", { when: format.dateTime(n.inventoryAsOf) }) : t("nodes.inventory.none")}
                    </p>
                    {d.inventoryJson ? <InventoryList json={d.inventoryJson} /> : n.inventoryAsOf ? <InventoryUnreadable /> : null}
                  </CardBody>
                </Card>
              </div>
              <div className="stagger flex min-w-0 flex-col gap-6 [--motion-stagger-step:90ms]">
                <Card as="section">
                  <CardHeader
                    title={t("nodes.desired.title")}
                    actions={
                      <Button size="sm" icon={<FilePenLine aria-hidden className="size-3.5" />} onClick={() => setDesiredOpen(true)}>
                        {t("nodes.desired.edit")}
                      </Button>
                    }
                  />
                  <CardBody>
                    <ResourceView resource={desired}>
                      {(dv) =>
                        dv.present && dv.envelope ? (
                          <Fields
                            items={[
                              [t("nodes.desired.generation"), String(dv.envelope.generation)],
                              [t("nodes.desired.expires"), format.dateTime(dv.envelope.expires_at)],
                              [t("nodes.desired.intents"), <pre key="i" className="max-h-40 overflow-auto font-mono text-2xs">{dv.envelope.intents_json}</pre>],
                            ]}
                          />
                        ) : (
                          <p className="text-sm text-fg-tertiary">{t("nodes.desired.none")}</p>
                        )
                      }
                    </ResourceView>
                  </CardBody>
                </Card>
                <Card as="section" className="border-state-danger/25 bg-(image:--danger-zone-bg)">
                  <CardHeader title={<span className="text-state-danger">{t("nodes.danger.title")}</span>} description={t("nodes.danger.hint")} />
                  <CardBody className="flex flex-wrap gap-3">
                    <ActionButton
                      op="node.leave"
                      resource={id}
                      variant="danger"
                      question={t("nodes.danger.leaveQuestion", { name: n.name || n.id })}
                      onRun={() =>
                        void run(async () => {
                          await source.leave(id);
                          void navigate({ to: "/nodes" });
                        }, t("nodes.danger.left"))
                      }
                    >
                      {t("nodes.danger.leave")}
                    </ActionButton>
                    <ActionButton
                      op="node.revoke"
                      resource={id}
                      variant="danger"
                      subject={n.name || n.id}
                      question={t("nodes.danger.revokeQuestion", { name: n.name || n.id })}
                      onRun={() =>
                        void run(async () => {
                          await source.revoke(id);
                          detail.reload();
                        }, t("nodes.danger.revoked"))
                      }
                    >
                      {t("nodes.danger.revoke")}
                    </ActionButton>
                  </CardBody>
                </Card>
              </div>
              <NodeEditDialog node={n} open={editing} onOpenChange={setEditing} onSaved={detail.reload} />
              <DesiredDialog id={id} open={desiredOpen} onOpenChange={setDesiredOpen} offline={offline} onSubmitted={desired.reload} />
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
  return <p role="alert" className="text-sm text-state-danger">{t("nodes.inventory.unparsable")}</p>;
}
