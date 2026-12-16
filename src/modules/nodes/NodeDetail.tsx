import { useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { TextField } from "../../components/base/TextField";
import { Badge } from "../../components/base/Badge";
import { ActionButton } from "../../components/composite/ActionButton";
import { Fields } from "../../components/composite/Fields";
import { ResourceView } from "../../components/composite/ResourceView";
import { useRunAction } from "../../components/composite/run-action";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { AppLink, useNavigation } from "../../routing";
import { PageScaffold } from "../../layout/PageScaffold";
import { NodeStatusBadge, staleHint } from "./labels";
import { asNodeStatus } from "./model";
import { useNodesSource } from "./nodes-source-context";

/** /nodes/$id：节点详情、Desired、改名/标签/离开/吊销。 */
export function NodeDetail({ id }: { id: string }) {
  const { t, format } = useI18n();
  const source = useNodesSource();
  const now = useNow();
  const run = useRunAction();
  const { navigate } = useNavigation();
  const detail = useResource((signal) => source.show(id, signal), [source, id]);
  const desired = useResource((signal) => source.getDesired(id, signal), [source, id]);
  const [name, setName] = useState<string | null>(null);
  const [labelsText, setLabelsText] = useState<string | null>(null);
  const [intents, setIntents] = useState('{"example":true}');
  const [ttl, setTtl] = useState("300");

  const reload = () => {
    detail.reload();
    desired.reload();
  };

  return (
    <PageScaffold
      title={t("nodes.detail.title")}
      description={t("nodes.detail.desc")}
      eyebrow={t("module.nodes")}
      regionLabel={t("nodes.detail.title")}
      actions={
        <div className="flex items-center gap-2">
          <AppLink to="/nodes" className="inline-flex items-center gap-1 text-sm text-fg-secondary hover:text-fg">
            <ArrowLeft aria-hidden className="size-3.5" />
            {t("nodes.back")}
          </AppLink>
          <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={reload}>
            {t("common.refresh")}
          </Button>
        </div>
      }
    >
      <ResourceView resource={detail}>
        {(d) => {
          const n = d.node;
          const editName = name ?? n.name;
          const editLabels = labelsText ?? Object.entries(n.labels).map(([k, v]) => k + "=" + v).join("\n");
          const offline = asNodeStatus(n.status) === "offline";
          return (
            <div className="flex flex-col gap-5">
              <Card as="section" className="overflow-hidden">
                <CardHeader
                  title={
                    <span className="flex flex-wrap items-center gap-3">
                      <span className="font-medium">{n.name || n.id}</span>
                      <NodeStatusBadge status={n.status} />
                      {staleHint(n.status, n.inventoryStale) ? <Badge tone="warning">{t("nodes.inventory.stale")}</Badge> : null}
                    </span>
                  }
                />
                <CardBody>
                  <Fields
                    items={[
                      [t("nodes.col.id"), n.id, { mono: true }],
                      [t("nodes.col.cert"), n.certFp || "—", { mono: true }],
                      [t("nodes.col.joined"), n.joinedAt ? format.dateTime(n.joinedAt) : "—"],
                      [t("nodes.col.lastSeen"), n.lastSeen ? format.dateTime(n.lastSeen) + " · " + format.relative(n.lastSeen, now) : "—"],
                      [t("nodes.col.generation"), String(n.appliedGeneration) + (n.pendingGeneration > n.appliedGeneration ? " → " + n.pendingGeneration : "")],
                      [t("nodes.col.capabilities"), n.capabilities.length ? n.capabilities.join(", ") : "—", { mono: true }],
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
                  {d.inventoryJson ? (
                    <pre className="max-h-64 overflow-auto rounded-md border border-line-subtle bg-inset p-3 font-mono text-2xs text-fg-secondary">{d.inventoryJson}</pre>
                  ) : null}
                </CardBody>
              </Card>

              <Card as="section">
                <CardHeader title={t("nodes.edit.title")} />
                <CardBody className="flex flex-col gap-3">
                  <TextField label={t("nodes.col.name")} value={editName} onChange={(e) => setName(e.target.value)} />
                  <ActionButton
                    op="node.rename"
                    resource={id}
                    onRun={() =>
                      void run(async () => {
                        await source.rename(id, editName.trim());
                        setName(null);
                        detail.reload();
                      }, t("nodes.edit.renamed"))
                    }
                  >
                    {t("nodes.edit.rename")}
                  </ActionButton>
                  <TextField
                    label={t("nodes.edit.labels")}
                    description={t("nodes.edit.labelsHint")}
                    value={editLabels}
                    onChange={(e) => setLabelsText(e.target.value)}
                  />
                  <ActionButton
                    op="node.labels.set"
                    resource={id}
                    onRun={() =>
                      void run(async () => {
                        const labels: Record<string, string> = {};
                        for (const line of editLabels.split(/\n|,/)) {
                          const i = line.indexOf("=");
                          if (i > 0) labels[line.slice(0, i).trim()] = line.slice(i + 1).trim();
                        }
                        await source.setLabels(id, labels);
                        setLabelsText(null);
                        detail.reload();
                      }, t("nodes.edit.labelsSet"))
                    }
                  >
                    {t("nodes.edit.setLabels")}
                  </ActionButton>
                </CardBody>
              </Card>

              <Card as="section">
                <CardHeader title={t("nodes.desired.title")} />
                <CardBody className="flex flex-col gap-3">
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
                  <TextField label={t("nodes.desired.intentsJson")} value={intents} onChange={(e) => setIntents(e.target.value)} mono />
                  <TextField label={t("nodes.desired.ttl")} type="number" value={ttl} onChange={(e) => setTtl(e.target.value)} />
                  <ActionButton
                    op="node.desired.submit"
                    resource={id}
                    blocked={offline ? t("nodes.desired.offlineBlocked") : undefined}
                    onRun={() =>
                      void run(async () => {
                        await source.submitDesired(id, intents, Math.max(30, Number(ttl) || 300));
                        desired.reload();
                      }, t("nodes.desired.submitted"))
                    }
                  >
                    {t("nodes.desired.submit")}
                  </ActionButton>
                </CardBody>
              </Card>

              <Card as="section">
                <CardHeader title={t("nodes.danger.title")} />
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
          );
        }}
      </ResourceView>
    </PageScaffold>
  );
}
