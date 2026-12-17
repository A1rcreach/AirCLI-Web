import { useState } from "react";
import { Save } from "lucide-react";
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
      reload();
    } catch (err) {
      setError(err);
      if (err instanceof ControlError && err.code === "AIR-CONFLICT") reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={t("services.overview.monitor")} className="material-glass flex min-w-0 flex-col rounded-lg p-4 wide:col-span-2">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-fg">{t("services.overview.monitor")}</h3>
        <span className="font-mono text-2xs text-fg-tertiary">{t("services.monitor.revision", { n: revision })}</span>
      </header>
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
