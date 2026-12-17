import { useState } from "react";
import { Pencil, Save } from "lucide-react";
import { Button } from "../../components/base/Button";
import { Badge } from "../../components/base/Badge";
import { Disclosure } from "../../components/base/Disclosure";
import { useI18n } from "../../i18n/i18n-context";
import { AccessFieldset, useFieldsetReason } from "../../access";
import { Switch } from "../../components/base/Switch";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { InlineError } from "../../components/composite/InlineError";
import { useToast } from "../../components/base/toast-context";
import { ControlError } from "../../control";
import { useServicesSource } from "./services-source-context";
import { useServiceDetail } from "./service-detail-context";
import { toWireMonitor, type ServiceDetail } from "./source";

type MonitorDraft = ServiceDetail["monitor"];

const linesOf = (items: readonly string[]) => items.join("\n");
const parseLines = (text: string) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

function draftOf(m: MonitorDraft): MonitorDraft {
  return {
    enabled: m.enabled,
    paths: [...m.paths],
    externalDeps: [...m.externalDeps],
    history: { ...m.history },
  };
}

function sameMonitor(a: MonitorDraft, b: MonitorDraft): boolean {
  return (
    a.enabled === b.enabled &&
    a.paths.join("\0") === b.paths.join("\0") &&
    a.externalDeps.join("\0") === b.externalDeps.join("\0") &&
    a.history.enabled === b.history.enabled &&
    a.history.interval === b.history.interval &&
    a.history.rawRetention === b.history.rawRetention &&
    a.history.aggregate === b.history.aggregate &&
    a.history.aggRetention === b.history.aggRetention
  );
}

/**
 * 服务概况里的监视配置编辑：经 service.update 只改 monitor。
 * 提交时带回 show 拿到的完整 spec 与当前 revision，避免清空契约其他字段；
 * revision 冲突（AIR-CONFLICT）明确提示并重读详情。
 * 默认只读摘要；点“编辑”才在原位展开表单（低频操作不常驻），降采样聚合两项收进“高级”。
 */
export function MonitorConfigPanel() {
  const { t } = useI18n();
  const { detail, reload } = useServiceDetail();
  const source = useServicesSource();
  const toast = useToast();
  const [draft, setDraft] = useState<MonitorDraft>(() => draftOf(detail.monitor));
  const [pathsText, setPathsText] = useState(() => linesOf(detail.monitor.paths));
  const [depsText, setDepsText] = useState(() => linesOf(detail.monitor.externalDeps));
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  // 外部 revision / monitor 变化时重置草稿（等同原 effect 依赖，避免 effect 内同步 setState）
  const [synced, setSynced] = useState(() => ({ revision: detail.info.revision, monitor: detail.monitor }));
  if (detail.info.revision !== synced.revision || detail.monitor !== synced.monitor) {
    setSynced({ revision: detail.info.revision, monitor: detail.monitor });
    setDraft(draftOf(detail.monitor));
    setPathsText(linesOf(detail.monitor.paths));
    setDepsText(linesOf(detail.monitor.externalDeps));
  }

  const parsed: MonitorDraft = {
    ...draft,
    paths: parseLines(pathsText),
    externalDeps: parseLines(depsText),
  };
  const dirty = !sameMonitor(parsed, detail.monitor);
  const name = detail.info.name;
  const revision = detail.info.revision;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await source.update({
        spec: detail.spec,
        monitor: toWireMonitor(parsed),
        revision,
      });
      toast({ title: t("services.monitor.saved", { name }), tone: "success" });
      setEditing(false);
      reload();
    } catch (err) {
      setError(err);
      if (err instanceof ControlError && err.code === "AIR-CONFLICT") reload();
    } finally {
      setBusy(false);
    }
  };

  const cancel = () => {
    setEditing(false);
    setError(null);
    setDraft(draftOf(detail.monitor));
    setPathsText(linesOf(detail.monitor.paths));
    setDepsText(linesOf(detail.monitor.externalDeps));
  };

  return (
    <section aria-label={t("services.overview.monitor")} className="material-glass flex min-w-0 flex-col rounded-lg p-4 wide:col-span-2">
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
      <AccessFieldset op="service.update" resource={name} legend={t("services.overview.monitor")}>
        <MonitorForm
          draft={draft}
          pathsText={pathsText}
          depsText={depsText}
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
          onPathsText={(v) => {
            setError(null);
            setPathsText(v);
          }}
          onDepsText={(v) => {
            setError(null);
            setDepsText(v);
          }}
          onSave={() => void save()}
        />
      </AccessFieldset>
      ) : (
        <MonitorSummary monitor={detail.monitor} />
      )}
    </section>
  );
}

function MonitorForm({
  draft,
  pathsText,
  depsText,
  parsed,
  dirty,
  busy,
  name,
  revision,
  error,
  onDraft,
  onPathsText,
  onDepsText,
  onSave,
}: {
  draft: MonitorDraft;
  pathsText: string;
  depsText: string;
  parsed: MonitorDraft;
  dirty: boolean;
  busy: boolean;
  name: string;
  revision: number;
  error: unknown;
  onDraft: (d: MonitorDraft | ((prev: MonitorDraft) => MonitorDraft)) => void;
  onPathsText: (v: string) => void;
  onDepsText: (v: string) => void;
  onSave: () => void;
}) {
  const { t } = useI18n();
  const denied = useFieldsetReason();
  const locked = Boolean(denied);
  const patch = (p: Partial<MonitorDraft>) => onDraft((d) => ({ ...d, ...p }));
  const patchHistory = (p: Partial<MonitorDraft["history"]>) => onDraft((d) => ({ ...d, history: { ...d.history, ...p } }));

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
          value={pathsText}
          onChange={(e) => onPathsText(e.target.value)}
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
          value={depsText}
          onChange={(e) => onDepsText(e.target.value)}
          placeholder={t("services.monitor.deps.placeholder")}
          spellCheck={false}
          disabled={locked}
        />
        <span className="text-xs text-fg-tertiary">{t("services.monitor.deps.hint")}</span>
      </label>
      <div className="rounded-md border border-line-subtle bg-inset/40 p-3">
        <Switch
          label={t("services.overview.history")}
          description={t("services.monitor.history.desc")}
          checked={parsed.history.enabled}
          onCheckedChange={(on) => patchHistory({ enabled: on })}
          disabled={locked}
        />
        {parsed.history.enabled ? (
          <div className="mt-3 grid grid-cols-1 gap-3 compact:grid-cols-2">
            <TextField
              label={t("services.monitor.history.interval")}
              mono
              value={draft.history.interval}
              onChange={(e) => patchHistory({ interval: e.target.value.trim() })}
              placeholder="30s"
              description={t("services.monitor.history.interval.hint")}
              disabled={locked}
            />
            <TextField
              label={t("services.monitor.history.rawRetention")}
              mono
              value={draft.history.rawRetention}
              onChange={(e) => patchHistory({ rawRetention: e.target.value.trim() })}
              placeholder="7d"
              description={t("services.monitor.history.rawRetention.hint")}
              disabled={locked}
            />
            <div className="compact:col-span-2">
              <Disclosure summary={t("services.monitor.history.advanced")} hint={t("services.monitor.history.advancedHint")}>
                <div className="grid grid-cols-1 gap-3 compact:grid-cols-2">
                <TextField
                  label={t("services.monitor.history.aggregate")}
                  mono
                  optional
                  value={draft.history.aggregate}
                  onChange={(e) => patchHistory({ aggregate: e.target.value.trim() })}
                  placeholder="1h"
                  description={t("services.monitor.history.aggregate.hint")}
                  disabled={locked}
                />
                <TextField
                  label={t("services.monitor.history.aggRetention")}
                  mono
                  optional
                  value={draft.history.aggRetention}
                  onChange={(e) => patchHistory({ aggRetention: e.target.value.trim() })}
                  placeholder="30d"
                  description={t("services.monitor.history.aggRetention.hint")}
                  disabled={locked}
                />
                </div>
              </Disclosure>
            </div>
          </div>
        ) : null}
      </div>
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
          variant="primary"
          icon={<Save aria-hidden className="size-3.5" />}
          question={t("services.monitor.saveQuestion", { name, revision: String(revision) })}
          blocked={busy ? t("access.pending") : denied ? undefined : !dirty ? t("services.monitor.unchanged") : undefined}
          onRun={onSave}
        >
          {t("services.monitor.save")}
        </ActionButton>
      </div>
    </div>
  );
}

/** 只读摘要：是否纳入监视、路径与外部依赖、资源历史 */
function MonitorSummary({ monitor }: { monitor: MonitorDraft }) {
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
      <dt className="text-fg-tertiary">{t("services.overview.history")}</dt>
      <dd className="text-fg-secondary">
        {monitor.history.enabled ? t("services.overview.historyOn") : t("services.overview.historyOff")}
        {monitor.history.enabled && monitor.history.interval ? <span className="ml-2 font-mono text-xs text-fg-tertiary">{monitor.history.interval}</span> : null}
      </dd>
    </dl>
  );
}
