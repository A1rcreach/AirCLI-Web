import { useMemo, useState } from "react";
import { Eye, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { EmptyState } from "../../components/composite/EmptyState";
import { Switch } from "../../components/base/Switch";
import { ActionButton } from "../../components/composite/ActionButton";
import { InlineError } from "../../components/composite/InlineError";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { useSources } from "../../app/sources-context";
import { useI18n } from "../../i18n/i18n-context";
import { summarizeRetentionPolicy, validateRetentionPolicy } from "../../primitive/retention";
import { describeSchedule, isValidTimeZone, validateSchedule } from "../../primitive/schedule";
import { isTargetCompatibleWithPolicy, type BackupPolicy, type BackupPolicyPreview } from "./model";
import { useBackupPolicies, useBackupPolicyMutations, useBackupTargets } from "./query";
import { emptyPolicyForm, formFromPolicy, sourceKindLabelKey, splitLines, type PolicyFormState } from "./policy-form";
import { PolicyFormDialog } from "./PolicyFormDialog";
import { PolicyPreviewDialog } from "./PolicyPreviewDialog";

export function PoliciesTab() {
  const { t, locale } = useI18n();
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
  const tzValid = useMemo(() => isValidTimeZone(form.timezone), [form.timezone]);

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
    const nodeId = form.source_kind === "hub_control" ? undefined : form.node_id.trim() || undefined;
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
      <PolicyFormDialog
        open={dialogOpen}
        editing={editing}
        form={form}
        setForm={setForm}
        compatibleTargets={compatibleTargets}
        scheduleCheck={scheduleCheck}
        tzValid={tzValid}
        formError={formError}
        apiError={apiError}
        saving={mutations.create.isPending || mutations.update.isPending}
        onClose={() => setDialogOpen(false)}
        onSave={() => void handleSave()}
      />

      {/* 服务端计划与保留预演对话框 */}
      <PolicyPreviewDialog preview={previewData} onClose={() => setPreviewData(null)} />
    </div>
  );
}
