import { queryMatchers, useActionMutation } from "../../api";
import { useState } from "react";
import { Pencil, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { Checkbox } from "../../components/base/Checkbox";
import { Select } from "../../components/base/Select";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { AccessFieldset } from "../../access/ui";
import { useFieldsetReason } from "../../access/ui";
import { Switch } from "../../components/base/Switch";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { InlineError } from "../../components/composite/InlineError";
import { ControlError } from "../../control";
import { useSources } from "../../app/sources-context";
import { useServiceDetail } from "./service-detail-context";
import { toWireMonitor, type ServiceDetail } from "./source";
import { ALERT_OPS, alertsProblem, collectProblem, ruleText, sameAlerts, sameCollect, type AlertRule, type MonitorCatalog } from "../service-alerts/public";
import { useMetricCatalog } from "../service-alerts/public";
import { useMetricLabel, useUnitLabel } from "../service-alerts/public";

type MonitorDraft = ServiceDetail["monitor"];

/** 表单里的文本：数字字段按输入的原样保留，提交前才解析（空 = 0，即系统默认） */
interface FormText {
  paths: string;
  deps: string;
  interval: string;
  retention: string;
  alerts: readonly { metric: string; op: string; threshold: string; forSeconds: string }[];
}

const linesOf = (items: readonly string[]) => items.join("\n");
const parseLines = (text: string) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
/** 非负整数文本：空是 0；不是整数时是 NaN（校验会报出来） */
const intOf = (text: string) => (text.trim() ? (/^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN) : 0);
const numOf = (text: string) => (text.trim() ? Number(text.trim()) : Number.NaN);

function textOf(m: MonitorDraft): FormText {
  return {
    paths: linesOf(m.paths),
    deps: linesOf(m.externalDeps),
    interval: m.collect.intervalSeconds ? String(m.collect.intervalSeconds) : "",
    retention: m.collect.retentionDays ? String(m.collect.retentionDays) : "",
    alerts: m.alerts.map((a) => ({ metric: a.metric, op: a.op, threshold: String(a.threshold), forSeconds: a.forSeconds ? String(a.forSeconds) : "" })),
  };
}

/** 草稿（开关与指标选择）加文本 → 要提交的配置 */
function parsedOf(draft: MonitorDraft, text: FormText): MonitorDraft {
  return {
    ...draft,
    paths: parseLines(text.paths),
    externalDeps: parseLines(text.deps),
    collect: { ...draft.collect, intervalSeconds: intOf(text.interval), retentionDays: intOf(text.retention) },
    alerts: text.alerts.map((a): AlertRule => ({ metric: a.metric, op: a.op, threshold: numOf(a.threshold), forSeconds: intOf(a.forSeconds) })),
  };
}

function sameMonitor(a: MonitorDraft, b: MonitorDraft): boolean {
  return a.enabled === b.enabled && a.paths.join("\0") === b.paths.join("\0") && a.externalDeps.join("\0") === b.externalDeps.join("\0") && sameCollect(a.collect, b.collect) && sameAlerts(a.alerts, b.alerts);
}

/**
 * 服务概况里的监视配置编辑：经 service.update 只改 monitor——行为监控（开关、路径、外部依赖）、
 * 指标采集（采集配置层：是否、多久一次、哪些指标、保留多久，0 / 不选 = 系统默认）与阈值告警规则。
 * 指标与上下限来自采集目录（service.monitor.catalog）；读不到目录的人能开关采集、改间隔与保留，指标与告警只读。
 * 提交时带回 show 拿到的完整 spec 与当前 revision，避免清空契约其他字段；revision 冲突（AIR-CONFLICT）明确提示并重读详情。
 * 默认只读摘要；点“编辑”才在原位展开表单（低频操作不常驻）。
 */
export function MonitorConfigPanel() {
  const { t } = useI18n();
  const { detail, reload } = useServiceDetail();
  const { services: source } = useSources();
  const { catalog } = useMetricCatalog();
  const [draft, setDraft] = useState<MonitorDraft>(detail.monitor);
  const [text, setText] = useState<FormText>(() => textOf(detail.monitor));
  const [error, setError] = useState<unknown>(null);
  const [editing, setEditing] = useState(false);
  // 外部 revision / monitor 变化时重置草稿（等同原 effect 依赖，避免 effect 内同步 setState）
  const [synced, setSynced] = useState(() => ({ revision: detail.info.revision, monitor: detail.monitor }));
  if (detail.info.revision !== synced.revision || detail.monitor !== synced.monitor) {
    setSynced({ revision: detail.info.revision, monitor: detail.monitor });
    setDraft(detail.monitor);
    setText(textOf(detail.monitor));
  }

  const parsed = parsedOf(draft, text);
  const dirty = !sameMonitor(parsed, detail.monitor);
  const name = detail.info.name;
  const revision = detail.info.revision;

  const saveMonitor = useActionMutation({
    mutationFn: () =>
      source.update({
        spec: detail.spec,
        monitor: toWireMonitor(parsed),
        revision,
      }),
    success: () => t("services.monitor.saved", { name }),
    errorToast: false,
    invalidate: [queryMatchers.hostServiceDetail(name)],
    onSuccess: () => setEditing(false),
    onError: (err) => {
      setError(err.cause);
      if (err.code === "AIR-CONFLICT") reload();
    },
  });
  const save = async () => {
    setError(null);
    await saveMonitor.run();
  };
  const busy = saveMonitor.isPending;

  const cancel = () => {
    setEditing(false);
    setError(null);
    setDraft(detail.monitor);
    setText(textOf(detail.monitor));
  };

  return (
    <section aria-label={t("services.overview.monitor")} data-surface="panel" data-panel-tone="glass" className="flex min-w-0 flex-col rounded-lg p-4 wide:col-span-2">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-fg">{t("services.overview.monitor")}</h3>
        <span className="flex items-center gap-3">
          <span className="font-mono text-2xs text-fg-tertiary">{t("services.monitor.revision", { n: revision })}</span>
          {editing ? (
            <Button size="sm" variant="ghost" onClick={cancel}>
              {t("services.monitor.cancel")}
            </Button>
          ) : (
            <Button size="sm" icon={<Pencil aria-hidden className="size-3.5" />} onClick={() => setEditing(true)}>
              {t("services.monitor.edit")}
            </Button>
          )}
        </span>
      </header>
      {editing ? (
      <AccessFieldset op="service.update" resource={name} params={{ spec: detail.spec, monitor: toWireMonitor(parsed), revision }} legend={t("services.overview.monitor")}>
        <MonitorForm
          text={text}
          catalog={catalog}
          spec={detail.spec}
          parsed={parsed}
          dirty={dirty}
          busy={busy}
          name={name}
          revision={revision}
          error={error}
          onDraft={(d) => {
            setError(null);
            setDraft(d);
          }}
          onText={(p) => {
            setError(null);
            setText((x) => ({ ...x, ...p }));
          }}
          onSave={() => void save()}
        />
      </AccessFieldset>
      ) : (
        <MonitorSummary monitor={detail.monitor} catalog={catalog} />
      )}
    </section>
  );
}

function MonitorForm({
  text,
  catalog,
  spec,
  parsed,
  dirty,
  busy,
  name,
  revision,
  error,
  onDraft,
  onText,
  onSave,
}: {
  text: FormText;
  catalog: MonitorCatalog | null;
  spec: ServiceDetail["spec"];
  parsed: MonitorDraft;
  dirty: boolean;
  busy: boolean;
  name: string;
  revision: number;
  error: unknown;
  onDraft: (d: MonitorDraft | ((prev: MonitorDraft) => MonitorDraft)) => void;
  onText: (p: Partial<FormText>) => void;
  onSave: () => void;
}) {
  const { t } = useI18n();
  const denied = useFieldsetReason();
  const locked = Boolean(denied);
  const patch = (p: Partial<MonitorDraft>) => onDraft((d) => ({ ...d, ...p }));
  const patchCollect = (p: Partial<MonitorDraft["collect"]>) => onDraft((d) => ({ ...d, collect: { ...d.collect, ...p } }));
  const cProblem = collectProblem(parsed.collect, catalog);
  const aProblem = alertsProblem(parsed.alerts, catalog);
  const invalid = cProblem ? tKey(t, "services.monitor.collect.problem.", cProblem) : aProblem ? tKey(t, "services.monitor.alerts.problem.", aProblem.problem, { n: aProblem.index + 1 }) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <Switch
        label={t("services.overview.monitorEnabled")}
        description={t("services.monitor.enabled.desc")}
        checked={parsed.enabled !== false}
        onCheckedChange={(on) => patch({ enabled: on })}
        disabled={locked}
      />
      <label className="flex flex-col gap-1.5">
        <span className="type-label text-fg-secondary">{t("services.overview.monitorPaths")}</span>
        <textarea
          className="min-h-24 rounded-md border border-line-subtle bg-surface px-3 py-2 font-mono text-xs text-fg outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
          value={text.paths}
          onChange={(e) => onText({ paths: e.target.value })}
          placeholder={t("services.monitor.paths.placeholder")}
          spellCheck={false}
          disabled={locked}
        />
        <span className="text-xs text-fg-tertiary">{t("services.monitor.paths.hint")}</span>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="type-label text-fg-secondary">{t("services.overview.externalDeps")}</span>
        <textarea
          className="min-h-20 rounded-md border border-line-subtle bg-surface px-3 py-2 font-mono text-xs text-fg outline-none focus:border-accent disabled:cursor-not-allowed disabled:opacity-60"
          value={text.deps}
          onChange={(e) => onText({ deps: e.target.value })}
          placeholder={t("services.monitor.deps.placeholder")}
          spellCheck={false}
          disabled={locked}
        />
        <span className="text-xs text-fg-tertiary">{t("services.monitor.deps.hint")}</span>
      </label>
      <CollectFields text={text} collect={parsed.collect} catalog={catalog} locked={locked} problem={cProblem} onCollect={patchCollect} onText={onText} />
      <AlertFields text={text} catalog={catalog} locked={locked} problem={aProblem} onText={onText} />
      {error instanceof ControlError && error.code === "AIR-CONFLICT" ? (
        <p role="alert" className="rounded-md border border-state-warning/40 bg-state-warning-soft px-3 py-2 text-sm text-fg">
          {t("services.monitor.conflict", { name })}
        </p>
      ) : null}
      {error ? <InlineError error={error} /> : null}
      <div className="flex justify-end">
        <ActionButton
          op="service.update"
          resource={name}
          params={{ spec, monitor: toWireMonitor(parsed), revision }}
          variant="primary"
          icon={<Save aria-hidden className="size-3.5" />}
          question={t("services.monitor.saveQuestion", { name, revision: String(revision) })}
          blocked={busy ? t("access.pending") : denied ? undefined : !dirty ? t("services.monitor.unchanged") : invalid}
          onRun={onSave}
        >
          {t("services.monitor.save")}
        </ActionButton>
      </div>
    </div>
  );
}

/** 指标采集：开关、间隔（秒）、保留（天）与指标；空 / 不选 = 系统默认（采集目录给出默认值与上下限） */
function CollectFields({
  text,
  collect,
  catalog,
  locked,
  problem,
  onCollect,
  onText,
}: {
  text: FormText;
  collect: MonitorDraft["collect"];
  catalog: MonitorCatalog | null;
  locked: boolean;
  problem: string | null;
  onCollect: (p: Partial<MonitorDraft["collect"]>) => void;
  onText: (p: Partial<FormText>) => void;
}) {
  const { t } = useI18n();
  const metricLabel = useMetricLabel();
  const l = catalog?.limits;
  const toggle = (metric: string, on: boolean) => {
    const order = catalog?.metrics.map((d) => d.name) ?? [];
    const next = on ? [...collect.metrics, metric] : collect.metrics.filter((m) => m !== metric);
    onCollect({ metrics: order.filter((m) => next.includes(m)) });
  };
  return (
    <div className="rounded-md border border-line-subtle bg-inset/40 p-3">
      <Switch label={t("services.monitor.collect")} description={t("services.monitor.collect.desc")} checked={collect.enabled} onCheckedChange={(on) => onCollect({ enabled: on })} disabled={locked} />
      {collect.enabled ? (
        <div className="mt-3 flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 compact:grid-cols-2">
            <TextField
              label={t("services.monitor.collect.interval")}
              mono
              inputMode="numeric"
              optional
              value={text.interval}
              onChange={(e) => onText({ interval: e.target.value })}
              placeholder={l ? String(l.defaultIntervalSeconds) : ""}
              description={l ? t("services.monitor.collect.intervalHint", { def: l.defaultIntervalSeconds, min: l.minIntervalSeconds, max: l.maxIntervalSeconds }) : t("services.monitor.collect.intervalHintPlain")}
              error={problem === "interval" ? t("services.monitor.collect.problem.interval") : undefined}
              disabled={locked}
            />
            <TextField
              label={t("services.monitor.collect.retention")}
              mono
              inputMode="numeric"
              optional
              value={text.retention}
              onChange={(e) => onText({ retention: e.target.value })}
              placeholder={l ? String(l.defaultRetentionDays) : ""}
              description={l ? t("services.monitor.collect.retentionHint", { def: l.defaultRetentionDays, max: l.maxRetentionDays }) : t("services.monitor.collect.retentionHintPlain")}
              error={problem === "retention" ? t("services.monitor.collect.problem.retention") : undefined}
              disabled={locked}
            />
          </div>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="type-label mb-1 text-fg-secondary">{t("services.monitor.collect.metrics")}</legend>
            {catalog ? (
              <>
                <div className="grid grid-cols-1 gap-x-3 compact:grid-cols-2 wide:grid-cols-3">
                  {catalog.metrics.map((d) => (
                    <Checkbox key={d.name} label={metricLabel(d.name)} description={d.name + (d.counter ? " · " + t("services.monitor.collect.counter") : "")} checked={collect.metrics.includes(d.name)} onCheckedChange={(on) => toggle(d.name, on)} disabled={locked} />
                  ))}
                </div>
                <span className="text-xs text-fg-tertiary">{t("services.monitor.collect.metricsHint", { list: catalog.defaultMetrics.map(metricLabel).join(", ") })}</span>
              </>
            ) : (
              <>
                <MetricList metrics={collect.metrics} />
                <span className="text-xs text-fg-tertiary">{t("services.monitor.catalogAdmin")}</span>
              </>
            )}
          </fieldset>
        </div>
      ) : null}
    </div>
  );
}

/** 阈值告警规则：指标、比较、阈值（指标原单位）、持续秒数（0 = 只看最新一点）；规则在采集开启时才评估 */
function AlertFields({ text, catalog, locked, problem, onText }: { text: FormText; catalog: MonitorCatalog | null; locked: boolean; problem: { index: number; problem: string } | null; onText: (p: Partial<FormText>) => void }) {
  const { t } = useI18n();
  const metricLabel = useMetricLabel();
  const unitLabel = useUnitLabel();
  const rows = text.alerts;
  const max = catalog?.limits.maxAlerts ?? 0;
  const set = (i: number, p: Partial<FormText["alerts"][number]>) => onText({ alerts: rows.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  const add = () => {
    const first = catalog?.metrics[0]?.name ?? "";
    onText({ alerts: [...rows, { metric: first, op: ">", threshold: "", forSeconds: "" }] });
  };
  const editable = Boolean(catalog) && !locked;
  return (
    <div className="rounded-md border border-line-subtle bg-inset/40 p-3">
      <header className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="type-label text-fg-secondary">{t("services.monitor.alerts")}</p>
          <p className="text-xs text-fg-tertiary">{t("services.monitor.alerts.desc")}</p>
        </div>
        <Button size="sm" icon={<Plus aria-hidden className="size-3.5" />} unavailableReason={!catalog ? t("services.monitor.catalogAdmin") : rows.length >= max ? t("services.monitor.alerts.tooMany", { n: max }) : undefined} disabled={locked} onClick={add}>
          {t("services.monitor.alerts.add")}
        </Button>
      </header>
      {rows.length === 0 ? <p className="text-sm text-fg-tertiary">{t("services.monitor.alerts.none")}</p> : null}
      <ul className="flex flex-col gap-3">
        {rows.map((r, i) => {
          const desc = catalog?.metrics.find((d) => d.name === r.metric);
          const bad = problem?.index === i ? problem.problem : null;
          const metrics = catalog ? catalog.metrics.map((d) => d.name) : [r.metric];
          return (
            <li key={i} className="grid grid-cols-1 items-start gap-2 rounded-md border border-line-subtle bg-surface/60 p-2 compact:grid-cols-[minmax(0,1.4fr)_5rem_minmax(0,1fr)_minmax(0,1fr)_auto]">
              <Select label={t("services.monitor.alerts.metric")} value={r.metric} onValueChange={(v) => set(i, { metric: v })} options={metrics.map((m) => ({ value: m, label: metricLabel(m) }))} error={bad === "metric" ? t("services.monitor.alerts.problem.metric", { n: i + 1 }) : undefined} disabled={!editable} />
              <Select label={t("services.monitor.alerts.op")} value={r.op} onValueChange={(v) => set(i, { op: v })} options={ALERT_OPS.map((o) => ({ value: o, label: o }))} disabled={!editable} />
              <TextField
                label={t("services.monitor.alerts.threshold")}
                mono
                inputMode="decimal"
                value={r.threshold}
                onChange={(e) => set(i, { threshold: e.target.value })}
                description={desc ? (desc.counter ? t("services.monitor.alerts.counterHint", { unit: unitLabel(desc.unit) }) : unitLabel(desc.unit)) : undefined}
                error={bad === "threshold" ? t("services.monitor.alerts.problem.threshold", { n: i + 1 }) : undefined}
                disabled={!editable}
              />
              <TextField
                label={t("services.monitor.alerts.for")}
                mono
                inputMode="numeric"
                optional
                value={r.forSeconds}
                onChange={(e) => set(i, { forSeconds: e.target.value })}
                placeholder="0"
                error={bad === "for" ? t("services.monitor.alerts.problem.for", { n: i + 1 }) : undefined}
                disabled={!editable}
              />
              <Button variant="ghost" size="sm" className="compact:mt-6" icon={<Trash2 aria-hidden className="size-3.5" />} disabled={!editable} onClick={() => onText({ alerts: rows.filter((_, j) => j !== i) })}>
                {t("services.monitor.alerts.remove")}
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function MetricList({ metrics }: { metrics: readonly string[] }) {
  const { t } = useI18n();
  const metricLabel = useMetricLabel();
  return metrics.length ? (
    <ul className="flex flex-wrap gap-1.5">
      {metrics.map((m) => (
        <li key={m} className="rounded-sm border border-line-subtle bg-inset px-1.5 py-0.5 text-xs text-fg-secondary">
          {metricLabel(m)}
        </li>
      ))}
    </ul>
  ) : (
    <span className="text-sm text-fg-tertiary">{t("services.monitor.collect.defaultMetrics")}</span>
  );
}

/** 只读摘要：是否纳入监视、路径与外部依赖、指标采集与告警规则 */
function MonitorSummary({ monitor, catalog }: { monitor: MonitorDraft; catalog: MonitorCatalog | null }) {
  const { t } = useI18n();
  const list = (items: readonly string[]) =>
    items.length ? (
      <ul className="flex flex-wrap gap-1.5">
        {items.map((x) => (
          <li key={x} className="rounded-sm border border-line-subtle bg-inset px-1.5 py-0.5 font-mono text-xs text-fg-secondary">
            {x}
          </li>
        ))}
      </ul>
    ) : (
      <span className="text-sm text-fg-tertiary">{t("services.monitor.none")}</span>
    );
  const c = monitor.collect;
  const interval = c.intervalSeconds || catalog?.limits.defaultIntervalSeconds;
  const retention = c.retentionDays || catalog?.limits.defaultRetentionDays;
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm compact:grid-cols-[10rem_minmax(0,1fr)]">
      <dt className="text-fg-tertiary">{t("services.overview.monitorEnabled")}</dt>
      <dd>
        <Badge tone={monitor.enabled !== false ? "success" : "neutral"} dot>
          {monitor.enabled !== false ? t("services.monitor.on") : t("services.monitor.off")}
        </Badge>
      </dd>
      <dt className="text-fg-tertiary">{t("services.overview.monitorPaths")}</dt>
      <dd>{list(monitor.paths)}</dd>
      <dt className="text-fg-tertiary">{t("services.overview.externalDeps")}</dt>
      <dd>{list(monitor.externalDeps)}</dd>
      <dt className="text-fg-tertiary">{t("services.monitor.collect")}</dt>
      <dd className="flex flex-col gap-1.5 text-fg-secondary">
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={c.enabled ? "success" : "neutral"} dot>
            {c.enabled ? t("services.monitor.on") : t("services.monitor.off")}
          </Badge>
          {c.enabled ? (
            <span className="font-mono text-xs text-fg-tertiary">
              {(interval ? t("services.monitor.collect.every", { s: interval }) : t("services.monitor.collect.defaultInterval")) + " · " + (retention ? t("services.monitor.collect.keep", { d: retention }) : t("services.monitor.collect.defaultRetention"))}
            </span>
          ) : null}
        </span>
        {c.enabled ? <MetricList metrics={c.metrics} /> : null}
      </dd>
      <dt className="text-fg-tertiary">{t("services.monitor.alerts")}</dt>
      <dd>{monitor.alerts.length ? list(monitor.alerts.map(ruleText)) : <span className="text-sm text-fg-tertiary">{t("services.monitor.alerts.none")}</span>}</dd>
    </dl>
  );
}
