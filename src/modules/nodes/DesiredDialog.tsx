import { queryKeys, useActionMutation } from "../../api";
import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Disclosure } from "../../components/base/Disclosure";
import { TextField } from "../../components/base/TextField";
import { Select } from "../../components/base/Select";
import { ActionButton } from "../../components/composite/ActionButton";
import { useSources } from "../../app/sources-context";
import {
  DESIRED_INTENTS,
  emptyDesiredStep,
  parseIntentsJson,
  stepsToIntentsJson,
  validateDesiredSteps,
  type DesiredStepDraft,
} from "./desired-steps";

/**
 * 编辑并提交签名期望的对话框：按步骤编辑（每步的期望状态与载荷是可选项，默认收起），也可切到原始 JSON；
 * 有效期（TTL）是低频参数，收在“高级”里。详情页主视图只显示当前期望的摘要。
 */
export function DesiredDialog({ id, open, onOpenChange, offline }: { id: string; open: boolean; onOpenChange: (open: boolean) => void; offline: boolean }) {
  const { t } = useI18n();
  const source = useSources().nodes;

  const [steps, setSteps] = useState<DesiredStepDraft[]>([emptyDesiredStep()]);
  const [showRaw, setShowRaw] = useState(false);
  const [rawJson, setRawJson] = useState("[]");
  const [ttl, setTtl] = useState("300");
  const [stepIssues, setStepIssues] = useState<{ index: number; message: string }[]>([]);

  const intentOptions = useMemo(() => DESIRED_INTENTS.map((v) => ({ value: v, label: v })), []);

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
    onOpenChange(false);
  };

  const submit = useActionMutation({
    mutationFn: submitDesired,
    success: () => t("nodes.desired.submitted"),
    invalidate: [queryKeys.hub.nodes.detail(id), queryKeys.hub.nodes.all],
  });
  const toggleRaw = () => {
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
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        width="lg"
        title={t("nodes.desired.title")}
        description={t("nodes.desired.formHint")}
        footer={
          <>
            <Button variant="ghost" className="mr-auto" onClick={toggleRaw}>
              {showRaw ? t("nodes.desired.editSteps") : t("nodes.desired.viewRaw")}
            </Button>
            <ActionButton
              op="node.desired.submit"
              resource={id}
              variant="primary"
              blocked={offline ? t("nodes.desired.offlineBlocked") : undefined}
              onRun={() => void submit.run()}
            >
              {t("nodes.desired.submit")}
            </ActionButton>
          </>
        }
      >
        <div className="flex flex-col gap-4">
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
                      <div className="compact:col-span-2">
                        <Disclosure summary={t("nodes.desired.optionalFields")} hint={s.expect || s.payloadText ? t("common.filter.active", { n: [s.expect, s.payloadText].filter(Boolean).length }) : t("nodes.desired.optionalHint")} defaultOpen={Boolean(s.expect || s.payloadText)}>
                          <div className="grid grid-cols-1 gap-3 compact:grid-cols-2">
                      <TextField
                        label={t("nodes.desired.expect")}
                        mono
                        value={s.expect}
                        onChange={(e) => patchStep(i, { expect: e.target.value })}
                      />
                      <label className="flex flex-col gap-1.5 compact:col-span-2">
                        <span className="type-label text-fg-secondary">
                          {t("nodes.desired.payload")}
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
                        </Disclosure>
                      </div>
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
          <Disclosure summary={t("nodes.desired.advanced")} hint={t("nodes.desired.ttlValue", { n: ttl })}>
            <TextField label={t("nodes.desired.ttl")} type="number" value={ttl} onChange={(e) => setTtl(e.target.value)} />
          </Disclosure>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function localizeIssue(t: (key: MessageKey, vars?: Record<string, string | number>) => string, message: string): string {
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
