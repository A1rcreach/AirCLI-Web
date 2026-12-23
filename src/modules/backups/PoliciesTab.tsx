import { useMemo, useState } from "react";
import { CalendarClock, Eye, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Checkbox } from "../../components/base/Checkbox";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { EmptyState } from "../../components/composite/EmptyState";
import { Segmented } from "../../components/base/Segmented";
import { Select } from "../../components/base/Select";
import { Switch } from "../../components/base/Switch";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { HashText } from "../../components/composite/HashText";
import { InlineError } from "../../components/composite/InlineError";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { useSources } from "../../app/sources-context";
import { useI18n } from "../../i18n/i18n-context";
import {
  DEFAULT_RETENTION_POLICY,
  summarizeRetentionPolicy,
  validateRetentionPolicy,
  type RetentionPolicy,
} from "../../primitive/retention";
import { describeSchedule, isValidTimeZone, nextRuns, validateSchedule } from "../../primitive/schedule";
import {
  SOURCE_KINDS,
  assertNever,
  isTargetCompatibleWithPolicy,
  type BackupPolicy,
  type BackupPolicyPreview,
  type MisfirePolicy,
  type SourceKind,
} from "./model";
import { useBackupPolicies, useBackupPolicyMutations, useBackupTargets } from "./query";

interface PolicyFormState {
  name: string;
  source_kind: SourceKind;
  node_id: string;
  service_name: string;
  mounts_text: string;
  paths_text: string;
  target_id: string;
  schedule_expr: string;
  timezone: string;
  misfire_policy: MisfirePolicy;
  verify_schedule_expr: string;
  restore_drill_days: string;
  failure_alert_threshold: string;
  retention: RetentionPolicy;
  enabled: boolean;
}

function emptyPolicyForm(defaultTargetId = ""): PolicyFormState {
  return {
    name: "",
    source_kind: "hub_control",
    node_id: "",
    service_name: "",
    mounts_text: "",
    paths_text: "",
    target_id: defaultTargetId,
    schedule_expr: "0 3 * * *",
    timezone: "UTC",
    misfire_policy: "skip",
    verify_schedule_expr: "",
    restore_drill_days: "30",
    failure_alert_threshold: "2",
    retention: { ...DEFAULT_RETENTION_POLICY },
    enabled: false,
  };
}

function formFromPolicy(p: BackupPolicy): PolicyFormState {
  return {
    name: p.name,
    source_kind: p.source_kind,
    node_id: p.node_id ?? "",
    service_name: p.source_spec.service_name ?? "",
    mounts_text: (p.source_spec.mounts ?? []).join("\n"),
    paths_text: (p.source_spec.paths ?? []).join("\n"),
    target_id: p.target_id,
    schedule_expr: p.schedule_expr,
    timezone: p.timezone,
    misfire_policy: p.misfire_policy,
    verify_schedule_expr: p.verify_schedule_expr ?? "",
    restore_drill_days: String(p.restore_drill_days),
    failure_alert_threshold: String(p.failure_alert_threshold),
    retention: { ...p.retention },
    enabled: p.enabled,
  };
}

function sourceKindLabelKey(kind: SourceKind) {
  switch (kind) {
    case "hub_control":
      return "backups.sourceKind.hub_control" as const;
    case "service_docker":
      return "backups.sourceKind.service_docker" as const;
    case "service_systemd_dir":
      return "backups.sourceKind.service_systemd_dir" as const;
    case "host_paths":
      return "backups.sourceKind.host_paths" as const;
    default:
      return assertNever(kind);
  }
}

function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Tab 2：备份策略（列表、启停开关、立即运行、服务端预览、新建/编辑抽屉集成 schedule & retention 原语）。 */
export function PoliciesTab() {
  const { t, locale, format } = useI18n();
  const source = useSources().backups;
  const policiesQ = useBackupPolicies();
  const targetsQ = useBackupTargets();
  const mutations = useBackupPolicyMutations();

  const policies = policiesQ.data ?? [];
  const targets = useMemo(() => targetsQ.data ?? [], [targetsQ.data]);
  const targetById = useMemo(() => new Map(targets.map((x) => [x.id, x])), [targets]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<BackupPolicy | null>(null);
  const [form, setForm] = useState<PolicyFormState>(() => emptyPolicyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<unknown>(null);

  const [previewData, setPreviewData] = useState<{ policy: BackupPolicy; result: BackupPolicyPreview } | null>(null);
  const [previewError, setPreviewError] = useState<unknown>(null);

  const compatibleTargets = useMemo(
    () => targets.filter((tgt) => isTargetCompatibleWithPolicy(tgt, form.source_kind, form.node_id.trim() || undefined)),
    [targets, form.source_kind, form.node_id],
  );

  const scheduleCheck = useMemo(() => validateSchedule(form.schedule_expr), [form.schedule_expr]);
  const scheduleDesc = useMemo(
    () => describeSchedule(form.schedule_expr, locale === "en" ? "en" : "zh-CN"),
    [form.schedule_expr, locale],
  );
  const tzValid = useMemo(() => isValidTimeZone(form.timezone), [form.timezone]);
  const localNextRuns = useMemo(() => {
    if (!scheduleCheck.ok || !tzValid) return [];
    try {
      return nextRuns(form.schedule_expr, { from: new Date(), timeZone: form.timezone.trim(), count: 5 });
    } catch {
      return [];
    }
  }, [scheduleCheck.ok, tzValid, form.schedule_expr, form.timezone]);

  const openCreate = () => {
    setEditing(null);
    const firstHubTarget = targets.find((x) => isTargetCompatibleWithPolicy(x, "hub_control", undefined));
    setForm(emptyPolicyForm(firstHubTarget?.id ?? ""));
    setFormError(null);
    setApiError(null);
    setDialogOpen(true);
  };

  const openEdit = (p: BackupPolicy) => {
    setEditing(p);
    setForm(formFromPolicy(p));
    setFormError(null);
    setApiError(null);
    setDialogOpen(true);
  };

  const handlePreview = async (p: BackupPolicy) => {
    setPreviewError(null);
    try {
      const result = await source.previewPolicy(p.id);
      setPreviewData({ policy: p, result });
    } catch (err) {
      setPreviewError(err);
    }
  };

  const handleSave = async () => {
    setFormError(null);
    setApiError(null);

    const name = form.name.trim();
    if (!name) return setFormError(t("backups.policies.errNameRequired"));
    const nodeId = form.source_kind === "hub_control" ? undefined : form.node_id.trim();
    if (form.source_kind !== "hub_control" && !nodeId) {
      return setFormError(t("backups.policies.errNodeRequired"));
    }
    if (!form.target_id || !compatibleTargets.some((x) => x.id === form.target_id)) {
      return setFormError(t("backups.policies.errTargetRequired"));
    }
    if (!scheduleCheck.ok) {
      return setFormError(t("backups.policies.errScheduleInvalid", { detail: scheduleCheck.error }));
    }
    if (!tzValid) {
      return setFormError(t("backups.policies.errTimezoneInvalid"));
    }
    const verifyExpr = form.verify_schedule_expr.trim();
    if (verifyExpr) {
      const vc = validateSchedule(verifyExpr);
      if (!vc.ok) return setFormError(t("backups.policies.errScheduleInvalid", { detail: vc.error }));
    }
    const retErr = validateRetentionPolicy(form.retention);
    if (retErr) return setFormError(t("backups.policies.errRetentionInvalid", { detail: retErr }));

    let sourceSpec: Record<string, unknown> = {};
    if (form.source_kind === "service_docker" || form.source_kind === "service_systemd_dir") {
      const svc = form.service_name.trim();
      if (!svc) return setFormError(t("backups.policies.errServiceRequired"));
      const mounts = splitLines(form.mounts_text);
      sourceSpec = form.source_kind === "service_docker" ? { service_name: svc, mounts } : { service_name: svc };
    } else if (form.source_kind === "host_paths") {
      const paths = splitLines(form.paths_text);
      if (paths.length === 0 || paths.some((p) => !p.startsWith("/"))) {
        return setFormError(t("backups.policies.errPathsRequired"));
      }
      sourceSpec = { paths };
    }

    const restoreDrillDays = Math.max(0, Number.parseInt(form.restore_drill_days, 10) || 0);
    const failureThreshold = Math.max(1, Number.parseInt(form.failure_alert_threshold, 10) || 1);

    try {
      if (editing) {
        await mutations.update.run({
          id: editing.id,
          name,
          source_spec: sourceSpec,
          target_id: form.target_id,
          schedule_expr: form.schedule_expr.trim(),
          timezone: form.timezone.trim(),
          misfire_policy: form.misfire_policy,
          retention: form.retention,
          verify_schedule_expr: verifyExpr || undefined,
          restore_drill_days: restoreDrillDays,
          failure_alert_threshold: failureThreshold,
          enabled: form.enabled,
        });
      } else {
        await mutations.create.run({
          name,
          source_kind: form.source_kind,
          node_id: nodeId,
          source_spec: sourceSpec,
          target_id: form.target_id,
          schedule_expr: form.schedule_expr.trim(),
          timezone: form.timezone.trim(),
          misfire_policy: form.misfire_policy,
          retention: form.retention,
          verify_schedule_expr: verifyExpr || undefined,
          restore_drill_days: restoreDrillDays,
          failure_alert_threshold: failureThreshold,
          enabled: form.enabled,
        });
      }
      setDialogOpen(false);
    } catch (err) {
      setApiError(err);
    }
  };

  const columns: Column<BackupPolicy>[] = [
    {
      key: "name",
      header: t("backups.policies.col.name"),
      cell: (row) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-fg">{row.name}</span>
          {row.consecutive_failures > 0 ? (
            <Badge tone="danger" dot>{row.consecutive_failures}×</Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: "source",
      header: t("backups.policies.col.source"),
      cell: (row) => (
        <div className="flex flex-col gap-0.5 text-xs">
          <span className="text-fg">{t(sourceKindLabelKey(row.source_kind))}</span>
          <span className="font-mono text-2xs text-fg-tertiary">
            {row.node_id ? `node:${row.node_id}` : "hub"}
            {row.source_spec.service_name ? ` · ${row.source_spec.service_name}` : ""}
          </span>
        </div>
      ),
    },
    {
      key: "target",
      header: t("backups.policies.col.target"),
      cell: (row) => {
        const tgt = targetById.get(row.target_id);
        return (
          <div className="flex flex-col gap-0.5 text-xs">
            <span className="text-fg">{tgt?.name ?? row.target_id}</span>
            {tgt ? <Badge tone="neutral">{t(`backups.transfer.${tgt.transfer_mode}`)}</Badge> : null}
          </div>
        );
      },
    },
    {
      key: "schedule",
      header: t("backups.policies.col.schedule"),
      cell: (row) => (
        <div className="flex flex-col gap-0.5 text-xs">
          <span className="text-fg">
            {describeSchedule(row.schedule_expr, locale === "en" ? "en" : "zh-CN") ?? row.schedule_expr}
          </span>
          <span className="font-mono text-2xs text-fg-tertiary">
            {row.schedule_expr} · {row.timezone}
          </span>
        </div>
      ),
    },
    {
      key: "retention",
      header: t("backups.policies.col.retention"),
      cell: (row) => (
        <span className="text-xs text-fg-secondary">
          {summarizeRetentionPolicy(row.retention, locale === "en" ? "en" : "zh-CN")}
        </span>
      ),
    },
    {
      key: "enabled",
      header: t("backups.policies.col.enabled"),
      cell: (row) => (
        <Switch
          label={row.name}
          checked={row.enabled}
          onCheckedChange={(on) => {
            if (on) void mutations.enable.run(row.id);
            else void mutations.disable.run(row.id);
          }}
        />
      ),
    },
    {
      key: "actions",
      header: t("backups.policies.col.actions"),
      cell: (row) => (
        <div className="flex items-center gap-1">
          <ActionButton
            op="backup.run.start"
            variant="ghost"
            size="sm"
            icon={<Play aria-hidden className="size-3.5" />}
            onRun={() => void mutations.startRun.run(row.id)}
          >
            {t("backups.policies.runNow")}
          </ActionButton>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={t("backups.policies.preview")}
            icon={<Eye aria-hidden className="size-3.5" />}
            onClick={() => void handlePreview(row)}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={t("backups.policies.edit")}
            icon={<Pencil aria-hidden className="size-3.5" />}
            onClick={() => openEdit(row)}
          />
          <ActionButton
            op="backup.policy.delete"
            variant="ghost"
            size="sm"
            aria-label={t("common.delete")}
            icon={<Trash2 aria-hidden className="size-3.5" />}
            question={t("backups.policies.deleteConfirm", { name: row.name })}
            onRun={() => void mutations.remove.run(row.id)}
          >
            {t("common.delete")}
          </ActionButton>
        </div>
      ),
    },
  ];

  const updateRet = (key: keyof RetentionPolicy, rawVal: string) => {
    const num = Number.parseInt(rawVal, 10);
    setForm((prev) => ({
      ...prev,
      retention: { ...prev.retention, [key]: Number.isFinite(num) ? num : 0 },
    }));
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-end">
        <Button type="button" variant="primary" size="sm" icon={<Plus aria-hidden className="size-3.5" />} onClick={openCreate}>
          {t("backups.policies.create")}
        </Button>
      </div>

      {policiesQ.error ? <InlineError error={policiesQ.error} /> : null}
      {previewError ? <InlineError error={previewError} /> : null}

      <DataTable
        rows={policies}
        columns={columns}
        rowKey={(p) => p.id}
        label={t("backups.policies.tableLabel")}
        empty={<EmptyState title={t("backups.policies.empty")} />}
      />

      {/* 新建 / 编辑策略对话框 */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          width="lg"
          title={editing ? t("backups.policies.edit") : t("backups.policies.create")}
          footer={
            <>
              <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={mutations.create.isPending || mutations.update.isPending}
                onClick={() => void handleSave()}
              >
                {t("backups.save")}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <TextField
              label={t("backups.policies.field.name")}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />

            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label={t("backups.policies.field.sourceKind")}
                value={form.source_kind}
                disabled={Boolean(editing)}
                options={SOURCE_KINDS.map((k) => ({ value: k, label: t(sourceKindLabelKey(k)) }))}
                onValueChange={(v) =>
                  setForm((f) => ({
                    ...f,
                    source_kind: v as SourceKind,
                    node_id: v === "hub_control" ? "" : f.node_id,
                    target_id: "",
                  }))
                }
              />

              {form.source_kind !== "hub_control" ? (
                <TextField
                  label={t("backups.policies.field.nodeId")}
                  description={t("backups.policies.field.nodeIdHint")}
                  disabled={Boolean(editing)}
                  value={form.node_id}
                  onChange={(e) => setForm((f) => ({ ...f, node_id: e.target.value }))}
                />
              ) : null}
            </div>

            {form.source_kind === "service_docker" || form.source_kind === "service_systemd_dir" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label={t("backups.policies.field.serviceName")}
                  value={form.service_name}
                  onChange={(e) => setForm((f) => ({ ...f, service_name: e.target.value }))}
                />
                {form.source_kind === "service_docker" ? (
                  <label className="flex flex-col gap-1">
                    <span className="type-label text-fg">{t("backups.policies.field.mounts")}</span>
                    <textarea
                      rows={2}
                      value={form.mounts_text}
                      onChange={(e) => setForm((f) => ({ ...f, mounts_text: e.target.value }))}
                      className="rounded-md border border-line bg-page px-3 py-1.5 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                    />
                  </label>
                ) : null}
              </div>
            ) : null}

            {form.source_kind === "host_paths" ? (
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("backups.policies.field.paths")}</span>
                <textarea
                  rows={3}
                  placeholder="/etc/myapp&#10;/var/lib/myapp"
                  value={form.paths_text}
                  onChange={(e) => setForm((f) => ({ ...f, paths_text: e.target.value }))}
                  className="rounded-md border border-line bg-page px-3 py-1.5 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
              </label>
            ) : null}

            {compatibleTargets.length > 0 ? (
              <Select
                label={t("backups.policies.field.target")}
                value={form.target_id}
                options={compatibleTargets.map((tgt) => ({
                  value: tgt.id,
                  label: `${tgt.name} (${tgt.kind} · ${tgt.transfer_mode})`,
                }))}
                onValueChange={(v) => setForm((f) => ({ ...f, target_id: v }))}
              />
            ) : (
              <p className="rounded-md border border-line-subtle bg-page/60 px-3 py-2 text-xs text-fg-secondary">
                {t("backups.policies.field.noCompatibleTarget")}
              </p>
            )}

            {/* 调度表达式 + 实时预览（src/primitive/schedule） */}
            <div className="grid gap-3 border-t border-line-subtle pt-3 sm:grid-cols-2">
              <TextField
                label={t("backups.policies.field.schedule")}
                description={scheduleDesc ?? t("backups.policies.field.scheduleHint")}
                error={!scheduleCheck.ok ? scheduleCheck.error : undefined}
                value={form.schedule_expr}
                onChange={(e) => setForm((f) => ({ ...f, schedule_expr: e.target.value }))}
              />
              <TextField
                label={t("backups.policies.field.timezone")}
                error={!tzValid ? t("backups.policies.errTimezoneInvalid") : undefined}
                value={form.timezone}
                onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
              />
            </div>

            {localNextRuns.length > 0 ? (
              <div className="rounded-lg bg-page/60 px-3 py-2 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-fg-secondary">
                  <CalendarClock aria-hidden className="size-3.5" />
                  <span>{t("backups.policies.previewNextTitle")}</span>
                </div>
                <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-2xs tabular-nums text-fg-tertiary">
                  {localNextRuns.map((d) => (
                    <li key={d.toISOString()}>{format.dateTime(Math.floor(d.getTime() / 1000))}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <span className="type-label text-fg">{t("backups.policies.field.misfire")}</span>
              <Segmented<MisfirePolicy>
                label={t("backups.policies.field.misfire")}
                value={form.misfire_policy}
                onValueChange={(v) => setForm((f) => ({ ...f, misfire_policy: v }))}
                options={[
                  { value: "skip", label: t("backups.misfire.skip") },
                  { value: "run_once", label: t("backups.misfire.run_once") },
                ]}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <TextField
                label={t("backups.policies.field.verifySchedule")}
                placeholder="0 4 * * 0"
                value={form.verify_schedule_expr}
                onChange={(e) => setForm((f) => ({ ...f, verify_schedule_expr: e.target.value }))}
              />
              <TextField
                label={t("backups.policies.field.restoreDrillDays")}
                type="number"
                min={0}
                value={form.restore_drill_days}
                onChange={(e) => setForm((f) => ({ ...f, restore_drill_days: e.target.value }))}
              />
              <TextField
                label={t("backups.policies.field.failureThreshold")}
                type="number"
                min={1}
                value={form.failure_alert_threshold}
                onChange={(e) => setForm((f) => ({ ...f, failure_alert_threshold: e.target.value }))}
              />
            </div>

            {/* GFS 保留策略 */}
            <div className="border-t border-line-subtle pt-3">
              <p className="type-label mb-2 text-fg">{t("backups.policies.field.retentionTitle")}</p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <TextField label={t("backups.policies.field.keepLast")} type="number" min={1} value={String(form.retention.keep_last)} onChange={(e) => updateRet("keep_last", e.target.value)} />
                <TextField label={t("backups.policies.field.minKeep")} type="number" min={1} value={String(form.retention.min_keep)} onChange={(e) => updateRet("min_keep", e.target.value)} />
                <TextField label={t("backups.policies.field.hourly")} type="number" min={0} value={String(form.retention.hourly)} onChange={(e) => updateRet("hourly", e.target.value)} />
                <TextField label={t("backups.policies.field.daily")} type="number" min={0} value={String(form.retention.daily)} onChange={(e) => updateRet("daily", e.target.value)} />
                <TextField label={t("backups.policies.field.weekly")} type="number" min={0} value={String(form.retention.weekly)} onChange={(e) => updateRet("weekly", e.target.value)} />
                <TextField label={t("backups.policies.field.monthly")} type="number" min={0} value={String(form.retention.monthly)} onChange={(e) => updateRet("monthly", e.target.value)} />
                <TextField label={t("backups.policies.field.yearly")} type="number" min={0} value={String(form.retention.yearly)} onChange={(e) => updateRet("yearly", e.target.value)} />
                <TextField label={t("backups.policies.field.maxAgeDays")} type="number" min={0} value={String(form.retention.max_age_days)} onChange={(e) => updateRet("max_age_days", e.target.value)} />
              </div>
            </div>

            <Checkbox
              label={t("backups.policies.field.enabledOptIn")}
              checked={form.enabled}
              onCheckedChange={(on) => setForm((f) => ({ ...f, enabled: on }))}
            />

            {formError ? <p role="alert" className="text-xs text-state-danger">{formError}</p> : null}
            {apiError ? <InlineError error={apiError} /> : null}
          </div>
        </DialogContent>
      </Dialog>

      {/* 服务端计划与保留预演对话框 */}
      <Dialog open={Boolean(previewData)} onOpenChange={(o) => !o && setPreviewData(null)}>
        <DialogContent
          title={t("backups.policies.previewDialogTitle")}
          description={previewData?.policy.name}
          footer={<Button type="button" onClick={() => setPreviewData(null)}>{t("common.close")}</Button>}
        >
          {previewData ? (
            <div className="flex flex-col gap-3 text-xs">
              <div>
                <p className="font-medium text-fg">{t("backups.policies.previewNextTitle")}</p>
                <ul className="mt-1.5 flex flex-col gap-1 font-mono text-2xs tabular-nums text-fg-secondary">
                  {previewData.result.next_runs.map((ts) => (
                    <li key={ts}>{format.dateTime(ts)}</li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap items-center gap-3 border-t border-line-subtle pt-3">
                <Badge tone="neutral">{t("backups.policies.previewKeep", { count: String(previewData.result.keep_ids.length) })}</Badge>
                <Badge tone="neutral">{t("backups.policies.previewDelete", { count: String(previewData.result.delete_ids.length) })}</Badge>
              </div>
              {previewData.result.anchor_id ? (
                <div className="flex items-center gap-2 text-fg-secondary">
                  <span>{t("backups.policies.previewAnchor")}:</span>
                  <HashText value={previewData.result.anchor_id} size={12} />
                </div>
              ) : null}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
