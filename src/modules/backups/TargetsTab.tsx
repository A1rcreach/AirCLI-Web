import { useState } from "react";
import { Pencil, Plus, Radar, Trash2 } from "lucide-react";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Checkbox } from "../../components/base/Checkbox";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { EmptyState } from "../../components/composite/EmptyState";
import { Segmented } from "../../components/base/Segmented";
import { Select } from "../../components/base/Select";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { InlineError } from "../../components/composite/InlineError";
import { WriteOnlySecretField } from "../../components/composite/WriteOnlySecretField";
import { shouldSendSecret } from "../../components/composite/write-only-secret";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { useI18n } from "../../i18n/i18n-context";
import {
  CONDITIONAL_CREATE_MODES,
  NETWORK_SCOPES,
  RETENTION_LOCK_MODES,
  TARGET_KINDS,
  TRANSFER_MODES,
  assertNever,
  type BackupTarget,
  type BackupTargetProbe,
  type ConditionalCreate,
  type NetworkScope,
  type ProbeState,
  type RetentionLockMode,
  type TargetKind,
  type TransferMode,
} from "./model";
import { useSources } from "../../app/sources-context";
import { useBackupTargetMutations, useBackupTargets } from "./query";

interface TargetFormState {
  name: string;
  kind: TargetKind;
  transfer_mode: TransferMode;
  node_id: string;
  network_scope: NetworkScope;
  conditional_create: ConditionalCreate;
  retention_lock_mode: RetentionLockMode;
  s3_lock_mode: "governance" | "compliance";
  s3_lock_days: string;
  generate_target_key: boolean;
  enabled: boolean;
  // S3
  s3_endpoint: string;
  s3_bucket: string;
  s3_region: string;
  s3_prefix: string;
  s3_addressing: "virtual" | "path";
  s3_access_key: string;
  s3_secret_key: string;
  s3_session_token: string;
  // SFTP
  sftp_host: string;
  sftp_port: string;
  sftp_username: string;
  sftp_path: string;
  sftp_prefix: string;
  sftp_host_key_pins: string;
  sftp_auth: "private_key" | "password";
  sftp_private_key: string;
  sftp_passphrase: string;
  sftp_password: string;
  // Filesystem
  fs_path: string;
  fs_prefix: string;
}

function emptyTargetForm(): TargetFormState {
  return {
    name: "",
    kind: "s3",
    transfer_mode: "hub_relay",
    node_id: "",
    network_scope: "public",
    conditional_create: "required",
    retention_lock_mode: "none",
    s3_lock_mode: "governance",
    s3_lock_days: "30",
    generate_target_key: true,
    enabled: false,
    s3_endpoint: "",
    s3_bucket: "",
    s3_region: "us-east-1",
    s3_prefix: "",
    s3_addressing: "virtual",
    s3_access_key: "",
    s3_secret_key: "",
    s3_session_token: "",
    sftp_host: "",
    sftp_port: "22",
    sftp_username: "",
    sftp_path: "",
    sftp_prefix: "",
    sftp_host_key_pins: "",
    sftp_auth: "private_key",
    sftp_private_key: "",
    sftp_passphrase: "",
    sftp_password: "",
    fs_path: "",
    fs_prefix: "",
  };
}

function formFromTarget(tgt: BackupTarget): TargetFormState {
  const base = emptyTargetForm();
  base.name = tgt.name;
  base.kind = tgt.kind;
  base.transfer_mode = tgt.transfer_mode;
  base.node_id = tgt.node_id ?? "";
  base.network_scope = tgt.network_scope;
  base.conditional_create = tgt.conditional_create;
  base.retention_lock_mode = tgt.retention_lock.mode;
  if (tgt.retention_lock.mode === "s3_object_lock") {
    base.s3_lock_mode = tgt.retention_lock.lock_mode;
    base.s3_lock_days = String(tgt.retention_lock.days);
  }
  base.enabled = tgt.enabled;

  switch (tgt.kind) {
    case "s3":
      base.s3_endpoint = tgt.config.endpoint;
      base.s3_bucket = tgt.config.bucket;
      base.s3_region = tgt.config.region;
      base.s3_prefix = tgt.config.prefix;
      base.s3_addressing = tgt.config.addressing;
      break;
    case "sftp":
      base.sftp_host = tgt.config.host;
      base.sftp_port = String(tgt.config.port);
      base.sftp_username = tgt.config.username;
      base.sftp_path = tgt.config.path;
      base.sftp_prefix = tgt.config.prefix;
      base.sftp_host_key_pins = tgt.config.host_key_pins.join("\n");
      base.sftp_auth = tgt.config.auth;
      break;
    case "filesystem":
      base.fs_path = tgt.config.path;
      base.fs_prefix = tgt.config.prefix;
      break;
    default:
      assertNever(tgt);
  }
  return base;
}

function probeTone(state: ProbeState): BadgeTone {
  switch (state) {
    case "passed":
      return "success";
    case "failed":
      return "danger";
    case "unprobed":
      return "neutral";
    default:
      return assertNever(state);
  }
}

/** Tab 3：存储目标（按 kind 判别表单、WriteOnlySecretField 密钥只写、direct/hub_relay 节点归属联动、能力探测）。 */
export function TargetsTab() {
  const { t } = useI18n();
  const source = useSources().backups;
  const targetsQ = useBackupTargets();
  const mutations = useBackupTargetMutations();
  const targets = targetsQ.data ?? [];

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<BackupTarget | null>(null);
  const [form, setForm] = useState<TargetFormState>(() => emptyTargetForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<unknown>(null);
  const [lastProbe, setLastProbe] = useState<{ name: string; result: BackupTargetProbe } | null>(null);
  const [probeError, setProbeError] = useState<unknown>(null);

  const closeDialog = () => {
    setDialogOpen(false);
    // 关闭弹窗后立即清空内存中的所有只写密钥字段
    setForm(emptyTargetForm());
    setEditing(null);
    setFormError(null);
    setApiError(null);
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyTargetForm());
    setFormError(null);
    setApiError(null);
    setDialogOpen(true);
  };

  const openEdit = (tgt: BackupTarget) => {
    setEditing(tgt);
    setForm(formFromTarget(tgt));
    setFormError(null);
    setApiError(null);
    setDialogOpen(true);
  };

  const handleProbe = async (tgt: BackupTarget) => {
    setProbeError(null);
    try {
      const res = await source.probeTarget(tgt.id);
      setLastProbe({ name: tgt.name, result: res });
      void targetsQ.refetch();
    } catch (err) {
      setProbeError(err);
    }
  };

  const handleSave = async () => {
    setFormError(null);
    setApiError(null);

    const name = form.name.trim();
    if (!name) return setFormError(t("backups.targets.errNameRequired"));

    const isFsDirect = form.kind === "filesystem" && form.transfer_mode === "direct";
    const nodeId = isFsDirect ? form.node_id.trim() : "";
    if (isFsDirect && !nodeId) {
      return setFormError(t("backups.targets.errNodeRequiredDirect"));
    }

    let config: Record<string, unknown>;
    let secret: Record<string, unknown> | undefined;
    let hasNewSecret = false;

    switch (form.kind) {
      case "s3": {
        if (!form.s3_endpoint.trim() || !form.s3_bucket.trim() || !form.s3_region.trim()) {
          return setFormError(t("backups.targets.errS3Required"));
        }
        config = {
          endpoint: form.s3_endpoint.trim(),
          bucket: form.s3_bucket.trim(),
          region: form.s3_region.trim(),
          prefix: form.s3_prefix.trim(),
          addressing: form.s3_addressing,
        };
        const ak = form.s3_access_key.trim();
        const sk = form.s3_secret_key.trim();
        hasNewSecret = shouldSendSecret(ak) || shouldSendSecret(sk);
        if (!editing && (!shouldSendSecret(ak) || !shouldSendSecret(sk))) {
          return setFormError(t("backups.targets.errS3SecretRequired"));
        }
        if (hasNewSecret) {
          if (!shouldSendSecret(ak) || !shouldSendSecret(sk)) {
            return setFormError(t("backups.targets.errS3SecretRequired"));
          }
          secret = {
            access_key_id: ak,
            secret_access_key: sk,
            ...(shouldSendSecret(form.s3_session_token) ? { session_token: form.s3_session_token.trim() } : {}),
          };
        }
        break;
      }
      case "sftp": {
        const port = Number.parseInt(form.sftp_port, 10);
        const pins = form.sftp_host_key_pins.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        if (!form.sftp_host.trim() || !Number.isInteger(port) || port < 1 || port > 65535 || !form.sftp_username.trim() || !form.sftp_path.trim().startsWith("/") || pins.length === 0) {
          return setFormError(t("backups.targets.errSftpRequired"));
        }
        config = {
          host: form.sftp_host.trim(),
          port,
          username: form.sftp_username.trim(),
          path: form.sftp_path.trim(),
          prefix: form.sftp_prefix.trim(),
          host_key_pins: pins,
          auth: form.sftp_auth,
        };
        if (form.sftp_auth === "private_key") {
          hasNewSecret = shouldSendSecret(form.sftp_private_key);
          if (!editing && !hasNewSecret) return setFormError(t("backups.targets.errSftpSecretRequired"));
          if (hasNewSecret) {
            secret = {
              auth: "private_key",
              private_key: form.sftp_private_key,
              ...(shouldSendSecret(form.sftp_passphrase) ? { passphrase: form.sftp_passphrase } : {}),
            };
          }
        } else {
          hasNewSecret = shouldSendSecret(form.sftp_password);
          if (!editing && !hasNewSecret) return setFormError(t("backups.targets.errSftpSecretRequired"));
          if (hasNewSecret) {
            secret = { auth: "password", password: form.sftp_password };
          }
        }
        break;
      }
      case "filesystem": {
        const p = form.fs_path.trim();
        if (!p.startsWith("/") || p === "/") return setFormError(t("backups.targets.errFsPath"));
        config = { path: p, prefix: form.fs_prefix.trim() };
        break;
      }
      default:
        return assertNever(form.kind);
    }

    const retentionLock =
      form.kind !== "s3"
        ? { mode: "none" }
        : form.retention_lock_mode === "s3_object_lock"
          ? { mode: "s3_object_lock", lock_mode: form.s3_lock_mode, days: Math.max(1, Number.parseInt(form.s3_lock_days, 10) || 1) }
          : { mode: form.retention_lock_mode };

    try {
      if (editing) {
        await mutations.update.run({
          id: editing.id,
          name,
          config,
          secret_action: hasNewSecret ? "replace" : "keep",
          secret: hasNewSecret ? secret : undefined,
          transfer_mode: form.transfer_mode,
          network_scope: form.network_scope,
          conditional_create: form.conditional_create,
          retention_lock: retentionLock,
          enabled: form.enabled,
        });
      } else {
        await mutations.create.run({
          name,
          kind: form.kind,
          node_id: isFsDirect ? nodeId : undefined,
          config,
          secret,
          generate_target_key: form.generate_target_key,
          transfer_mode: form.transfer_mode,
          network_scope: form.network_scope,
          conditional_create: form.conditional_create,
          retention_lock: retentionLock,
          enabled: form.enabled,
        });
      }
      closeDialog();
    } catch (err) {
      setApiError(err);
    }
  };

  const columns: Column<BackupTarget>[] = [
    {
      key: "name",
      header: t("backups.targets.col.name"),
      cell: (row) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-fg">{row.name}</span>
          <span className="font-mono text-2xs text-fg-tertiary">
            {row.kind === "s3"
              ? `${row.config.bucket} @ ${row.config.region}`
              : row.kind === "sftp"
                ? `${row.config.username}@${row.config.host}:${row.config.port}`
                : row.config.path}
          </span>
        </div>
      ),
    },
    {
      key: "kind",
      header: t("backups.targets.col.kind"),
      cell: (row) => <Badge tone="neutral">{t(`backups.targetKind.${row.kind}`)}</Badge>,
    },
    {
      key: "transfer",
      header: t("backups.targets.col.transfer"),
      cell: (row) => (
        <div className="flex flex-col gap-0.5 text-xs">
          <span className="text-fg">{t(`backups.transfer.${row.transfer_mode}`)}</span>
          <span className="font-mono text-2xs text-fg-tertiary">
            {row.node_id ? `node:${row.node_id}` : "hub"}
          </span>
        </div>
      ),
    },
    {
      key: "lock",
      header: t("backups.targets.col.lock"),
      cell: (row) => (
        <span className="text-xs text-fg-secondary">
          {t(`backups.lockMode.${row.retention_lock.mode}`)}
          {row.retention_lock.mode === "s3_object_lock" ? ` (${row.retention_lock.days}d)` : ""}
        </span>
      ),
    },
    {
      key: "probe",
      header: t("backups.targets.col.probe"),
      cell: (row) => (
        <div className="flex flex-col gap-0.5">
          <Badge tone={probeTone(row.probe_state)} dot>
            {t(`backups.probeState.${row.probe_state}`)}
          </Badge>
          {row.probe_detail ? <span className="max-w-xs truncate text-2xs text-fg-tertiary">{row.probe_detail}</span> : null}
        </div>
      ),
    },
    {
      key: "enabled",
      header: t("backups.targets.col.enabled"),
      cell: (row) => (
        <Badge tone={row.enabled ? "success" : "neutral"} dot>
          {row.enabled ? t("backups.status.enabled") : t("backups.status.disabled")}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: t("backups.targets.col.actions"),
      cell: (row) => (
        <div className="flex items-center gap-1">
          <ActionButton
            op="backup.target.probe"
            variant="ghost"
            size="sm"
            icon={<Radar aria-hidden className="size-3.5" />}
            onRun={() => void handleProbe(row)}
          >
            {t("backups.targets.probe")}
          </ActionButton>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={t("backups.targets.edit")}
            icon={<Pencil aria-hidden className="size-3.5" />}
            onClick={() => openEdit(row)}
          />
          <ActionButton
            op="backup.target.delete"
            variant="ghost"
            size="sm"
            aria-label={t("common.delete")}
            icon={<Trash2 aria-hidden className="size-3.5" />}
            question={t("backups.targets.deleteConfirm", { name: row.name })}
            onRun={() => void mutations.remove.run(row.id)}
          >
            {t("common.delete")}
          </ActionButton>
        </div>
      ),
    },
  ];

  const secretKeyPrefix = editing?.id ?? "new";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-end">
        <Button type="button" variant="primary" size="sm" icon={<Plus aria-hidden className="size-3.5" />} onClick={openCreate}>
          {t("backups.targets.create")}
        </Button>
      </div>

      {targetsQ.error ? <InlineError error={targetsQ.error} /> : null}
      {probeError ? <InlineError error={probeError} /> : null}

      {lastProbe ? (
        <section className="rounded-lg border border-line-subtle bg-raised/70 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-fg">
              {t("backups.targets.probePanelTitle")} · {lastProbe.name}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={lastProbe.result.reachable ? "success" : "danger"} dot>
                {t("backups.targets.probeReachable")}: {lastProbe.result.reachable ? t("backups.targets.yes") : t("backups.targets.no")}
              </Badge>
              <Badge tone="neutral">
                {t("backups.targets.probeCondCreate")}: {lastProbe.result.conditional_create_supported ? t("backups.targets.yes") : t("backups.targets.no")}
              </Badge>
              <Badge tone="neutral">
                {t("backups.targets.probeObjLock")}: {lastProbe.result.object_lock_supported ? t("backups.targets.yes") : t("backups.targets.no")}
              </Badge>
              <Badge tone="neutral">
                {t("backups.targets.probeFsync")}: {lastProbe.result.fsync_supported ? t("backups.targets.yes") : t("backups.targets.no")}
              </Badge>
            </div>
          </div>
          {lastProbe.result.detail ? <p className="mt-1.5 font-mono text-2xs text-fg-tertiary">{lastProbe.result.detail}</p> : null}
        </section>
      ) : null}

      <DataTable
        rows={targets}
        columns={columns}
        rowKey={(tgt) => tgt.id}
        label={t("backups.targets.tableLabel")}
        empty={<EmptyState title={t("backups.targets.empty")} />}
      />

      <Dialog open={dialogOpen} onOpenChange={(o) => !o && closeDialog()}>
        <DialogContent
          width="lg"
          title={editing ? t("backups.targets.edit") : t("backups.targets.create")}
          footer={
            <>
              <Button type="button" variant="ghost" onClick={closeDialog}>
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
                    onValueChange={(v) => setForm((f) => ({ ...f, s3_addressing: v as "virtual" | "path" }))}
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
                  onValueChange={(v) => setForm((f) => ({ ...f, sftp_auth: v as "private_key" | "password" }))}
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
                onValueChange={(v) => setForm((f) => ({ ...f, network_scope: v as NetworkScope }))}
              />
              <Select
                label={t("backups.targets.field.conditionalCreate")}
                value={form.conditional_create}
                options={CONDITIONAL_CREATE_MODES.map((c) => ({ value: c, label: t(`backups.condCreate.${c}`) }))}
                onValueChange={(v) => setForm((f) => ({ ...f, conditional_create: v as ConditionalCreate }))}
              />
              <Select
                label={t("backups.targets.field.retentionLockMode")}
                value={form.retention_lock_mode}
                options={RETENTION_LOCK_MODES.filter((m) => form.kind === "s3" || m === "none").map((m) => ({
                  value: m,
                  label: t(`backups.lockMode.${m}`),
                }))}
                onValueChange={(v) => setForm((f) => ({ ...f, retention_lock_mode: v as RetentionLockMode }))}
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
                  onValueChange={(v) => setForm((f) => ({ ...f, s3_lock_mode: v as "governance" | "compliance" }))}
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
    </div>
  );
}
