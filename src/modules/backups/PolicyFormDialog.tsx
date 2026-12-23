import { useMemo, type Dispatch, type SetStateAction } from "react";
import { CalendarClock } from "lucide-react";
import { Button } from "../../components/base/Button";
import { Checkbox } from "../../components/base/Checkbox";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Segmented } from "../../components/base/Segmented";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { InlineError } from "../../components/composite/InlineError";
import { useI18n } from "../../i18n/i18n-context";
import type { RetentionPolicy } from "../../primitive/retention";
import { describeSchedule, nextRuns, validateSchedule } from "../../primitive/schedule";
import { fromUnixMillis } from "../../primitive/time";
import { SOURCE_KINDS, type BackupPolicy, type BackupTarget, type MisfirePolicy, type SourceKind } from "./model";
import { sourceKindLabelKey, type PolicyFormState } from "./policy-form";

interface PolicyFormDialogProps {
  open: boolean;
  editing: BackupPolicy | null;
  form: PolicyFormState;
  setForm: Dispatch<SetStateAction<PolicyFormState>>;
  compatibleTargets: readonly BackupTarget[];
  scheduleCheck: ReturnType<typeof validateSchedule>;
  tzValid: boolean;
  formError: string | null;
  apiError: unknown;
  saving: boolean;
  onClose: () => void;
  onSave: () => void;
}

/** 新建 / 编辑备份策略对话框：数据源、目标、调度实时预览与 GFS 保留策略 */
export function PolicyFormDialog({
  open,
  editing,
  form,
  setForm,
  compatibleTargets,
  scheduleCheck,
  tzValid,
  formError,
  apiError,
  saving,
  onClose,
  onSave,
}: PolicyFormDialogProps) {
  const { t, locale, format } = useI18n();
  const scheduleDesc = useMemo(
    () => describeSchedule(form.schedule_expr, locale === "en" ? "en" : "zh-CN"),
    [form.schedule_expr, locale],
  );
  const localNextRuns = useMemo(() => {
    if (!scheduleCheck.ok || !tzValid) return [];
    try {
      return nextRuns(form.schedule_expr, { from: new Date(), timeZone: form.timezone.trim(), count: 5 });
    } catch {
      return [];
    }
  }, [scheduleCheck.ok, tzValid, form.schedule_expr, form.timezone]);

  const updateRet = (key: keyof RetentionPolicy, rawVal: string) => {
    const num = Number.parseInt(rawVal, 10);
    setForm((prev) => ({
      ...prev,
      retention: { ...prev.retention, [key]: Number.isFinite(num) ? num : 0 },
    }));
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        width="lg"
        title={editing ? t("backups.policies.edit") : t("backups.policies.create")}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="button" variant="primary" disabled={saving} onClick={onSave}>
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
                    <li key={d.toISOString()}>{format.dateTime(fromUnixMillis(d.getTime()))}</li>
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
  );
}
