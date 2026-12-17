import { useMemo, useState } from "react";
import { ArrowLeft, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { TextField } from "../../components/base/TextField";
import { Select } from "../../components/base/Select";
import { Badge } from "../../components/base/Badge";
import { ActionButton } from "../../components/composite/ActionButton";
import { Fields } from "../../components/composite/Fields";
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
import {
  DESIRED_INTENTS,
  emptyDesiredStep,
  parseIntentsJson,
  stepsToIntentsJson,
  validateDesiredSteps,
  type DesiredStepDraft,
} from "./desired-steps";

/** /nodes/$id：节点详情、签名期望、改名/标签/离开/吊销。 */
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
  const [steps, setSteps] = useState<DesiredStepDraft[]>([emptyDesiredStep()]);
  const [showRaw, setShowRaw] = useState(false);
  const [rawJson, setRawJson] = useState("[]");
  const [ttl, setTtl] = useState("300");
  const [stepIssues, setStepIssues] = useState<{ index: number; message: string }[]>([]);

  const intentOptions = useMemo(
    () => DESIRED_INTENTS.map((v) => ({ value: v, label: v })),
    [],
  );

  const reload = () => {
    detail.reload();
    desired.reload();
  };

  const patchStep = (i: number, patch: Partial<DesiredStepDraft>) => {
    setSteps((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)));
    setStepIssues([]);
  };

  const syncRawFromSteps = (next: DesiredStepDraft[]) => {
    try {
      setRawJson(JSON.stringify(
        next.map((s) => {
          const o: Record<string, unknown> = { intent: s.intent, target: s.target };
          if (s.expect.trim()) o.expect = s.expect.trim();
          if (s.payloadText.trim()) o.payload = JSON.parse(s.payloadText);
          return o;
        }),
        null,
        2,
      ));
    } catch {
      setRawJson(stepsToIntentsJson(next.map((s) => ({ ...s, payloadText: "" }))));
    }
  };

  const resolveStepsForSubmit = (): DesiredStepDraft[] => {
    if (!showRaw) return steps;
    const parsed = parseIntentsJson(rawJson);
    if (!parsed) throw new Error(t("nodes.desired.rawInvalid"));
    return parsed;
  };

  const submitDesired = async () => {
    const draft = resolveStepsForSubmit();
    const issues = validateDesiredSteps(draft);
    setStepIssues(issues);
    const first = issues[0];
    if (first) {
      const where = first.index > 0 ? t("nodes.desired.stepN", { n: first.index }) : t("nodes.desired.steps");
      throw new Error(where + "：" + localizeIssue(t, first.message));
    }
    const intentsJson = stepsToIntentsJson(draft);
    await source.submitDesired(id, intentsJson, Math.max(30, Number(ttl) || 300));
    setSteps(draft);
    syncRawFromSteps(draft);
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
                      [t("nodes.col.capabilities"), n.capabilities.length ? (
                        <span key="caps" className="flex flex-wrap gap-1.5">
                          {n.capabilities.map((c) => (
                            <Badge key={c} tone="neutral">{c}</Badge>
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
                <CardHeader
                  title={t("nodes.desired.title")}
                  actions={
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (!showRaw) {
                          syncRawFromSteps(steps);
                          setShowRaw(true);
                        } else {
                          const parsed = parseIntentsJson(rawJson);
                          if (parsed) {
                            setSteps(parsed.length ? parsed : [emptyDesiredStep()]);
                            setStepIssues([]);
                          }
                          setShowRaw(false);
                        }
                      }}
                    >
                      {showRaw ? t("nodes.desired.editSteps") : t("nodes.desired.viewRaw")}
                    </Button>
                  }
                />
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

                  <p className="text-sm text-fg-secondary">{t("nodes.desired.formHint")}</p>

                  {showRaw ? (
                    <label className="flex flex-col gap-1.5">
                      <span className="type-label text-fg">{t("nodes.desired.intentsJson")}</span>
                      <textarea
                        className="min-h-36 rounded-md border border-line-subtle bg-surface px-3 py-2 font-mono text-xs text-fg outline-none focus:border-accent"
                        value={rawJson}
                        onChange={(e) => {
                          setRawJson(e.target.value);
                          setStepIssues([]);
                        }}
                        spellCheck={false}
                        aria-invalid={stepIssues.length > 0 || undefined}
                      />
                      <span className="text-xs text-fg-tertiary">{t("nodes.desired.rawHint")}</span>
                    </label>
                  ) : (
                    <fieldset className="flex flex-col gap-3">
                      <legend className="type-label text-fg">{t("nodes.desired.steps")}</legend>
                      {steps.map((s, i) => {
                        const localIssues = stepIssues.filter((x) => x.index === i + 1);
                        return (
                          <div key={i} className="rounded-md border border-line-subtle bg-inset p-3">
                            <div className="mb-3 flex items-center justify-between gap-2">
                              <span className="text-sm font-medium text-fg">{t("nodes.desired.stepN", { n: i + 1 })}</span>
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<Trash2 aria-hidden className="size-3.5" />}
                                disabled={steps.length <= 1}
                                onClick={() => {
                                  setSteps((prev) => prev.filter((_, j) => j !== i));
                                  setStepIssues([]);
                                }}
                              >
                                <span className="sr-only">{t("nodes.desired.removeStep")}</span>
                              </Button>
                            </div>
                            <div className="grid grid-cols-1 gap-3 compact:grid-cols-2">
                              <Select
                                label={t("nodes.desired.intent")}
                                value={s.intent}
                                onValueChange={(v) => patchStep(i, { intent: v })}
                                options={intentOptions}
                                error={(() => { const hit = localIssues.find((x) => x.message.startsWith("intent") || x.message.startsWith("unknown")); const first = localIssues[0]; return hit && first ? localizeIssue(t, first.message) : undefined; })()}
                              />
                              <TextField
                                label={t("nodes.desired.target")}
                                mono
                                value={s.target}
                                onChange={(e) => patchStep(i, { target: e.target.value })}
                                error={localIssues.some((x) => x.message.includes("target")) ? localizeIssue(t, "target required") : undefined}
                              />
                              <TextField
                                label={t("nodes.desired.expect")}
                                optional
                                mono
                                value={s.expect}
                                onChange={(e) => patchStep(i, { expect: e.target.value })}
                                description={t("nodes.desired.expectHint")}
                              />
                              <label className="flex flex-col gap-1.5 compact:col-span-2">
                                <span className="type-label text-fg-secondary">
                                  {t("nodes.desired.payload")} <span className="text-fg-tertiary">({t("field.optional")})</span>
                                </span>
                                <textarea
                                  className="min-h-16 rounded-md border border-line-subtle bg-surface px-3 py-2 font-mono text-xs text-fg outline-none focus:border-accent"
                                  value={s.payloadText}
                                  onChange={(e) => patchStep(i, { payloadText: e.target.value })}
                                  spellCheck={false}
                                  placeholder="{}"
                                />
                                {localIssues.some((x) => x.message.includes("payload")) ? (
                                  <span className="text-xs text-state-danger">{localizeIssue(t, "payload must be valid JSON")}</span>
                                ) : (
                                  <span className="text-xs text-fg-tertiary">{t("nodes.desired.payloadHint")}</span>
                                )}
                              </label>
                            </div>
                          </div>
                        );
                      })}
                      <div>
                        <Button
                          size="sm"
                          icon={<Plus aria-hidden className="size-3.5" />}
                          onClick={() => {
                            setSteps((prev) => [...prev, emptyDesiredStep()]);
                            setStepIssues([]);
                          }}
                        >
                          {t("nodes.desired.addStep")}
                        </Button>
                      </div>
                      {(() => { const issue = stepIssues.find((x) => x.index === 0); return issue ? (
                        <p className="text-sm text-state-danger">{localizeIssue(t, issue.message)}</p>
                      ) : null; })()}
                    </fieldset>
                  )}

                  <TextField label={t("nodes.desired.ttl")} type="number" value={ttl} onChange={(e) => setTtl(e.target.value)} />
                  <ActionButton
                    op="node.desired.submit"
                    resource={id}
                    blocked={offline ? t("nodes.desired.offlineBlocked") : undefined}
                    onRun={() => void run(submitDesired, t("nodes.desired.submitted"))}
                  >
                    {t("nodes.desired.submit")}
                  </ActionButton>
                </CardBody>
              </Card>

              <Card as="section" className="border-dashed border-state-danger/30">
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

function localizeIssue(t: (key: import("../../i18n/locale").MessageKey, vars?: Record<string, string | number>) => string, message: string): string {
  switch (message) {
    case "at least one step required":
      return t("nodes.desired.errNeedStep");
    case "intent required":
      return t("nodes.desired.errIntent");
    case "target required":
      return t("nodes.desired.errTarget");
    case "payload must be valid JSON":
      return t("nodes.desired.errPayload");
    default:
      if (message.startsWith("unknown intent:")) {
        return t("nodes.desired.errUnknownIntent", { intent: message.slice("unknown intent: ".length) });
      }
      return message;
  }
}

/** 有快照时间却没有快照内容：同样明确提示无法解析，不留空白 */
function InventoryUnreadable() {
  const { t } = useI18n();
  return <p role="alert" className="text-sm text-state-danger">{t("nodes.inventory.unparsable")}</p>;
}
