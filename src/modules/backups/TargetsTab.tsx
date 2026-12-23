import { useState } from "react";
import { Pencil, Plus, Radar, Trash2 } from "lucide-react";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { EmptyState } from "../../components/composite/EmptyState";
import { ActionButton } from "../../components/composite/ActionButton";
import { InlineError } from "../../components/composite/InlineError";
import { shouldSendSecret } from "../../components/composite/write-only-secret";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { useI18n } from "../../i18n/i18n-context";
import { assertNever, type BackupTarget, type BackupTargetProbe } from "./model";
import { useSources } from "../../app/sources-context";
import { useBackupTargetMutations, useBackupTargets } from "./query";
import { emptyTargetForm, formFromTarget, probeTone, type TargetFormState } from "./target-form";
import { TargetFormDialog } from "./TargetFormDialog";
import { TargetProbePanel } from "./TargetProbePanel";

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



  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-end">
        <Button type="button" variant="primary" size="sm" icon={<Plus aria-hidden className="size-3.5" />} onClick={openCreate}>
          {t("backups.targets.create")}
        </Button>
      </div>

      {targetsQ.error ? <InlineError error={targetsQ.error} /> : null}
      {probeError ? <InlineError error={probeError} /> : null}


      {lastProbe ? <TargetProbePanel probe={lastProbe} /> : null}

      <DataTable
        rows={targets}
        columns={columns}
        rowKey={(tgt) => tgt.id}
        label={t("backups.targets.tableLabel")}
        empty={<EmptyState title={t("backups.targets.empty")} />}
      />

      <TargetFormDialog
        open={dialogOpen}
        editing={editing}
        form={form}
        setForm={setForm}
        formError={formError}
        apiError={apiError}
        saving={mutations.create.isPending || mutations.update.isPending}
        onClose={closeDialog}
        onSave={() => void handleSave()}
      />
    </div>
  );
}
