import type { Dispatch, SetStateAction } from "react";
import { Button } from "../../components/base/Button";
import { Checkbox } from "../../components/base/Checkbox";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Segmented } from "../../components/base/Segmented";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { InlineError } from "../../components/composite/InlineError";
import { WriteOnlySecretField } from "../../components/composite/WriteOnlySecretField";
import { useI18n } from "../../i18n/i18n-context";
import {
  CONDITIONAL_CREATE_MODES,
  NETWORK_SCOPES,
  RETENTION_LOCK_MODES,
  TARGET_KINDS,
  TRANSFER_MODES,
  type BackupTarget,
  type TargetKind,
  type TransferMode,
} from "./model";
import type { TargetFormState } from "./target-form";

interface TargetFormDialogProps {
  open: boolean;
  editing: BackupTarget | null;
  form: TargetFormState;
  setForm: Dispatch<SetStateAction<TargetFormState>>;
  formError: string | null;
  apiError: unknown;
  saving: boolean;
  onClose: () => void;
  onSave: () => void;
}

/** 新建 / 编辑存储目标对话框：按 kind 判别的后端配置与只写密钥字段 */
export function TargetFormDialog({ open, editing, form, setForm, formError, apiError, saving, onClose, onSave }: TargetFormDialogProps) {
  const { t } = useI18n();
  const secretKeyPrefix = editing?.id ?? "new";
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        width="lg"
        title={editing ? t("backups.targets.edit") : t("backups.targets.create")}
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
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                label={t("backups.targets.field.name")}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
              <Select
                label={t("backups.targets.field.kind")}
                value={form.kind}
                disabled={Boolean(editing)}
                options={TARGET_KINDS.map((k) => ({ value: k, label: t(`backups.targetKind.${k}`) }))}
                onValueChange={(v) => {
                  const nextKind = v as TargetKind;
                  setForm((f) => ({
                    ...f,
                    kind: nextKind,
                    node_id: nextKind === "filesystem" && f.transfer_mode === "direct" ? f.node_id : "",
                    retention_lock_mode: "none",
                    s3_access_key: "",
                    s3_secret_key: "",
                    s3_session_token: "",
                    sftp_private_key: "",
                    sftp_passphrase: "",
                    sftp_password: "",
                  }));
                }}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <span className="type-label text-fg">{t("backups.targets.field.transferMode")}</span>
                <Segmented<TransferMode>
                  label={t("backups.targets.field.transferMode")}
                  value={form.transfer_mode}
                  disabled={Boolean(editing) && form.kind === "filesystem"}
                  onValueChange={(v) =>
                    setForm((f) => ({
                      ...f,
                      transfer_mode: v,
                      node_id: f.kind === "filesystem" && v === "direct" ? f.node_id : "",
                    }))
                  }
                  options={TRANSFER_MODES.map((m) => ({ value: m, label: t(`backups.transfer.${m}`) }))}
                />
              </div>

              {form.kind === "filesystem" && form.transfer_mode === "direct" ? (
                <TextField
                  label={t("backups.targets.field.nodeId")}
                  description={t("backups.targets.field.nodeIdDirectHint")}
                  disabled={Boolean(editing)}
                  value={form.node_id}
                  onChange={(e) => setForm((f) => ({ ...f, node_id: e.target.value }))}
                />
              ) : null}
            </div>

            {/* 按 kind 判别的后端配置与只写密钥 */}
            {form.kind === "s3" ? (
              <div className="flex flex-col gap-3 border-t border-line-subtle pt-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField label={t("backups.targets.field.s3Endpoint")} placeholder="https://s3.amazonaws.com" value={form.s3_endpoint} onChange={(e) => setForm((f) => ({ ...f, s3_endpoint: e.target.value }))} />
                  <TextField label={t("backups.targets.field.s3Bucket")} value={form.s3_bucket} onChange={(e) => setForm((f) => ({ ...f, s3_bucket: e.target.value }))} />
                  <TextField label={t("backups.targets.field.s3Region")} value={form.s3_region} onChange={(e) => setForm((f) => ({ ...f, s3_region: e.target.value }))} />
                  <Select
                    label={t("backups.targets.field.s3Addressing")}
                    value={form.s3_addressing}
                    options={[
                      { value: "virtual", label: "virtual" },
                      { value: "path", label: "path" },
                    ]}
                    onValueChange={(v) => setForm((f) => ({ ...f, s3_addressing: v }))}
                  />
                  <TextField label={t("backups.targets.field.prefix")} value={form.s3_prefix} onChange={(e) => setForm((f) => ({ ...f, s3_prefix: e.target.value }))} />
                </div>

                <WriteOnlySecretField
                  key={`${secretKeyPrefix}-s3-ak`}
                  label={t("backups.targets.field.s3AccessKey")}
                  hasSecret={Boolean(editing?.secret_set)}
                  value={form.s3_access_key}
                  onChange={(v) => setForm((f) => ({ ...f, s3_access_key: v }))}
                />
                <WriteOnlySecretField
                  key={`${secretKeyPrefix}-s3-sk`}
                  label={t("backups.targets.field.s3SecretKey")}
                  hasSecret={Boolean(editing?.secret_set)}
                  value={form.s3_secret_key}
                  onChange={(v) => setForm((f) => ({ ...f, s3_secret_key: v }))}
                />
                <WriteOnlySecretField
                  key={`${secretKeyPrefix}-s3-st`}
                  label={t("backups.targets.field.s3SessionToken")}
                  hasSecret={Boolean(editing?.secret_set)}
                  value={form.s3_session_token}
                  onChange={(v) => setForm((f) => ({ ...f, s3_session_token: v }))}
                />
              </div>
            ) : form.kind === "sftp" ? (
              <div className="flex flex-col gap-3 border-t border-line-subtle pt-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <TextField label={t("backups.targets.field.sftpHost")} value={form.sftp_host} onChange={(e) => setForm((f) => ({ ...f, sftp_host: e.target.value }))} />
                  <TextField label={t("backups.targets.field.sftpPort")} type="number" min={1} max={65535} value={form.sftp_port} onChange={(e) => setForm((f) => ({ ...f, sftp_port: e.target.value }))} />
                  <TextField label={t("backups.targets.field.sftpUser")} value={form.sftp_username} onChange={(e) => setForm((f) => ({ ...f, sftp_username: e.target.value }))} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField label={t("backups.targets.field.sftpPath")} placeholder="/backups" value={form.sftp_path} onChange={(e) => setForm((f) => ({ ...f, sftp_path: e.target.value }))} />
                  <TextField label={t("backups.targets.field.prefix")} value={form.sftp_prefix} onChange={(e) => setForm((f) => ({ ...f, sftp_prefix: e.target.value }))} />
                </div>
                <label className="flex flex-col gap-1">
                  <span className="type-label text-fg">{t("backups.targets.field.sftpHostKeyPins")}</span>
                  <textarea
                    rows={2}
                    placeholder="SHA256:..."
                    value={form.sftp_host_key_pins}
                    onChange={(e) => setForm((f) => ({ ...f, sftp_host_key_pins: e.target.value }))}
                    className="rounded-md border border-line bg-page px-3 py-1.5 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                  />
                </label>
                <Select
                  label={t("backups.targets.field.sftpAuth")}
                  value={form.sftp_auth}
                  options={[
                    { value: "private_key", label: "private_key" },
                    { value: "password", label: "password" },
                  ]}
                  onValueChange={(v) => setForm((f) => ({ ...f, sftp_auth: v }))}
                />
                {form.sftp_auth === "private_key" ? (
                  <>
                    <WriteOnlySecretField
                      key={`${secretKeyPrefix}-sftp-pk`}
                      label={t("backups.targets.field.sftpPrivateKey")}
                      hasSecret={Boolean(editing?.secret_set)}
                      value={form.sftp_private_key}
                      onChange={(v) => setForm((f) => ({ ...f, sftp_private_key: v }))}
                    />
                    <WriteOnlySecretField
                      key={`${secretKeyPrefix}-sftp-pp`}
                      label={t("backups.targets.field.sftpPassphrase")}
                      hasSecret={Boolean(editing?.secret_set)}
                      value={form.sftp_passphrase}
                      onChange={(v) => setForm((f) => ({ ...f, sftp_passphrase: v }))}
                    />
                  </>
                ) : (
                  <WriteOnlySecretField
                    key={`${secretKeyPrefix}-sftp-pw`}
                    label={t("backups.targets.field.sftpPassword")}
                    hasSecret={Boolean(editing?.secret_set)}
                    value={form.sftp_password}
                    onChange={(v) => setForm((f) => ({ ...f, sftp_password: v }))}
                  />
                )}
              </div>
            ) : (
              <div className="grid gap-3 border-t border-line-subtle pt-3 sm:grid-cols-2">
                <TextField label={t("backups.targets.field.fsPath")} placeholder="/mnt/backups" value={form.fs_path} onChange={(e) => setForm((f) => ({ ...f, fs_path: e.target.value }))} />
                <TextField label={t("backups.targets.field.prefix")} value={form.fs_prefix} onChange={(e) => setForm((f) => ({ ...f, fs_prefix: e.target.value }))} />
              </div>
            )}

            {/* 安全边界与不可变锁 */}
            <div className="grid gap-3 border-t border-line-subtle pt-3 sm:grid-cols-3">
              <Select
                label={t("backups.targets.field.networkScope")}
                value={form.network_scope}
                options={NETWORK_SCOPES.map((s) => ({ value: s, label: t(`backups.netScope.${s}`) }))}
                onValueChange={(v) => setForm((f) => ({ ...f, network_scope: v }))}
              />
              <Select
                label={t("backups.targets.field.conditionalCreate")}
                value={form.conditional_create}
                options={CONDITIONAL_CREATE_MODES.map((c) => ({ value: c, label: t(`backups.condCreate.${c}`) }))}
                onValueChange={(v) => setForm((f) => ({ ...f, conditional_create: v }))}
              />
              <Select
                label={t("backups.targets.field.retentionLockMode")}
                value={form.retention_lock_mode}
                options={RETENTION_LOCK_MODES.filter((m) => form.kind === "s3" || m === "none").map((m) => ({
                  value: m,
                  label: t(`backups.lockMode.${m}`),
                }))}
                onValueChange={(v) => setForm((f) => ({ ...f, retention_lock_mode: v }))}
              />
            </div>

            {form.kind === "s3" && form.retention_lock_mode === "s3_object_lock" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label={t("backups.targets.field.s3LockMode")}
                  value={form.s3_lock_mode}
                  options={[
                    { value: "governance", label: "governance" },
                    { value: "compliance", label: "compliance" },
                  ]}
                  onValueChange={(v) => setForm((f) => ({ ...f, s3_lock_mode: v }))}
                />
                <TextField
                  label={t("backups.targets.field.s3LockDays")}
                  type="number"
                  min={1}
                  value={form.s3_lock_days}
                  onChange={(e) => setForm((f) => ({ ...f, s3_lock_days: e.target.value }))}
                />
              </div>
            ) : null}

            <div className="flex flex-col gap-2">
              {!editing ? (
                <Checkbox
                  label={t("backups.targets.field.generateTargetKey")}
                  checked={form.generate_target_key}
                  onCheckedChange={(on) => setForm((f) => ({ ...f, generate_target_key: on }))}
                />
              ) : null}
              <Checkbox
                label={t("backups.targets.field.enabledOptIn")}
                checked={form.enabled}
                onCheckedChange={(on) => setForm((f) => ({ ...f, enabled: on }))}
              />
            </div>

            {formError ? <p role="alert" className="text-xs text-state-danger">{formError}</p> : null}
            {apiError ? <InlineError error={apiError} /> : null}
          </div>
      </DialogContent>
    </Dialog>
  );
}
