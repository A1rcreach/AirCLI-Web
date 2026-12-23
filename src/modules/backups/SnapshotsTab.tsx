import { useMemo, useState } from "react";
import { KeyRound, Pin, PinOff, ShieldCheck, Terminal, Trash2 } from "lucide-react";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Checkbox } from "../../components/base/Checkbox";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { EmptyState } from "../../components/composite/EmptyState";
import { Select } from "../../components/base/Select";
import { ActionButton } from "../../components/composite/ActionButton";
import { CopyCmdButton } from "./CopyCmdButton";
import { HashText } from "../../components/composite/HashText";
import { InlineError } from "../../components/composite/InlineError";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { formatBytes } from "../../i18n/format";
import { useI18n } from "../../i18n/i18n-context";
import {
  assertNever,
  buildDrillReportCommand,
  buildOfflineVerifyCommand,
  buildRestoreHubCommand,
  type BackupSnapshot,
  type VerifyState,
} from "./model";
import {
  useBackupPolicies,
  useBackupSnapshotMutations,
  useBackupSnapshots,
  useRecoveryKeyStatus,
} from "./query";
import { RecoveryKeyDialog } from "./RecoveryKeyDialog";
import { unixSeconds } from "../../primitive/time";

function verifyBadgeTone(state: VerifyState): BadgeTone {
  switch (state) {
    case "unverified":
    case "verified_integrity":
    case "verified_restore":
      return "neutral";
    case "verify_failed":
      return "danger";
    default:
      return assertNever(state);
  }
}

/** Tab 4：快照与演练（ACBK 快照表、完整性校验、固定/删除、离线恢复 CLI 指引与 Recovery Key 仪式）。 */
export function SnapshotsTab() {
  const { t, locale, format } = useI18n();
  const [policyFilter, setPolicyFilter] = useState<string>("__all__");
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [drillSnap, setDrillSnap] = useState<BackupSnapshot | null>(null);
  const [rkDialog, setRkDialog] = useState<{ open: boolean; mode: "init" | "rotate" }>({ open: false, mode: "init" });

  const policiesQ = useBackupPolicies();
  const rkQ = useRecoveryKeyStatus();
  const snapshotsQ = useBackupSnapshots({
    policy_id: policyFilter === "__all__" ? undefined : policyFilter,
    include_deleted: includeDeleted,
  });
  const mutations = useBackupSnapshotMutations();

  const policies = useMemo(() => policiesQ.data ?? [], [policiesQ.data]);
  const policyNameById = useMemo(() => new Map(policies.map((p) => [p.id, p.name])), [policies]);
  const snapshots = snapshotsQ.data ?? [];
  const activeRk = rkQ.data?.active;

  const columns: Column<BackupSnapshot>[] = [
    {
      key: "id",
      header: t("backups.snapshots.col.id"),
      cell: (row) => (
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-1.5">
            <HashText value={row.id} size={12} />
            {row.pinned ? <Badge tone="neutral">{t("backups.snapshots.pinnedBadge")}</Badge> : null}
            {row.deleted_at ? <Badge tone="neutral">{t("backups.snapshots.deletedBadge")}</Badge> : null}
          </div>
          <span className="font-mono text-2xs text-fg-tertiary">{row.envelope_kind}</span>
        </div>
      ),
    },
    {
      key: "policy",
      header: t("backups.snapshots.col.policy"),
      cell: (row) => <span className="text-xs text-fg">{policyNameById.get(row.policy_id) ?? row.policy_id}</span>,
    },
    {
      key: "verify",
      header: t("backups.snapshots.col.verify"),
      cell: (row) => (
        <Badge tone={verifyBadgeTone(row.verify_state)} dot={row.verify_state === "verify_failed"}>
          {t(`backups.verifyState.${row.verify_state}`)}
        </Badge>
      ),
    },
    {
      key: "size",
      header: t("backups.snapshots.col.size"),
      cell: (row) => (
        <span className="font-mono text-xs tabular-nums text-fg-secondary">
          {formatBytes(locale, row.ciphertext_bytes, "iec")}
        </span>
      ),
    },
    {
      key: "chain",
      header: t("backups.snapshots.col.chain"),
      cell: (row) => (
        <div className="flex flex-col gap-0.5">
          <HashText value={row.manifest_sha256} size={10} />
          <span className="font-mono text-2xs text-fg-tertiary">
            {row.prev_manifest_sha256 ? `← ${row.prev_manifest_sha256.slice(0, 10)}` : t("backups.drill.chainGenesis")}
          </span>
        </div>
      ),
    },
    {
      key: "created",
      header: t("backups.snapshots.col.created"),
      cell: (row) => (
        <span className="font-mono text-xs tabular-nums text-fg-tertiary">
          {format.dateTime(unixSeconds(row.created_at))}
        </span>
      ),
    },
    {
      key: "actions",
      header: t("backups.snapshots.col.actions"),
      cell: (row) =>
        row.deleted_at ? (
          <span className="text-xs text-fg-tertiary">—</span>
        ) : (
          <div className="flex items-center gap-1">
            <ActionButton
              op="backup.snapshot.verify"
              variant="ghost"
              size="sm"
              icon={<ShieldCheck aria-hidden className="size-3.5" />}
              onRun={() => void mutations.verify.run(row.id)}
            >
              {t("backups.snapshots.verify")}
            </ActionButton>
            {row.pinned ? (
              <ActionButton
                op="backup.snapshot.unpin"
                variant="ghost"
                size="sm"
                aria-label={t("backups.snapshots.unpin")}
                icon={<PinOff aria-hidden className="size-3.5" />}
                onRun={() => void mutations.unpin.run(row.id)}
              >
                {t("backups.snapshots.unpin")}
              </ActionButton>
            ) : (
              <ActionButton
                op="backup.snapshot.pin"
                variant="ghost"
                size="sm"
                aria-label={t("backups.snapshots.pin")}
                icon={<Pin aria-hidden className="size-3.5" />}
                onRun={() => void mutations.pin.run(row.id)}
              >
                {t("backups.snapshots.pin")}
              </ActionButton>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={<Terminal aria-hidden className="size-3.5" />}
              onClick={() => setDrillSnap(row)}
            >
              {t("backups.snapshots.drill")}
            </Button>
            <ActionButton
              op="backup.snapshot.delete"
              variant="ghost"
              size="sm"
              aria-label={t("common.delete")}
              blocked={row.pinned ? t("backups.snapshots.pinnedBadge") : undefined}
              icon={<Trash2 aria-hidden className="size-3.5" />}
              question={t("backups.snapshots.deleteConfirm", { id: row.id })}
              onRun={() => void mutations.remove.run(row.id)}
            >
              {t("common.delete")}
            </ActionButton>
          </div>
        ),
    },
  ];

  const verifyCmd = drillSnap ? buildOfflineVerifyCommand(drillSnap.id) : "";
  const drillReportCmd = drillSnap ? buildDrillReportCommand(drillSnap.id) : "";
  const restoreHubCmd = drillSnap ? buildRestoreHubCommand(drillSnap.id) : "";

  return (
    <div className="flex flex-col gap-5">
      {/* Recovery Key 离线安全边界与仪式入口 */}
      <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-line-subtle bg-raised/70 px-5 py-4">
        <div className="flex max-w-2xl flex-col gap-1">
          <div className="flex items-center gap-2">
            <KeyRound aria-hidden className="size-4 text-fg-secondary" />
            <h3 className="text-sm font-medium text-fg">{t("backups.rk.title")}</h3>
            {activeRk ? <Badge tone="success" dot>{t("backups.rk.activeBadge")}</Badge> : null}
          </div>
          <p className="text-xs leading-relaxed text-fg-secondary">{t("backups.rk.boundaryBody")}</p>
          {activeRk ? (
            <div className="mt-1 flex items-center gap-2 text-xs text-fg-tertiary">
              <span>{t("backups.rk.fingerprint")}:</span>
              <HashText value={activeRk.fingerprint} size={16} />
            </div>
          ) : null}
        </div>
        {activeRk ? (
          <ActionButton
            op="backup.recovery_key.rotate"
            variant="secondary"
            size="sm"
            question={t("backups.rk.rotateConfirm")}
            onRun={() => setRkDialog({ open: true, mode: "rotate" })}
          >
            {t("backups.rk.rotate")}
          </ActionButton>
        ) : (
          <Button
            type="button"
            variant="primary"
            size="sm"
            icon={<KeyRound aria-hidden className="size-3.5" />}
            onClick={() => setRkDialog({ open: true, mode: "init" })}
          >
            {t("backups.rk.init")}
          </Button>
        )}
      </section>

      {/* 筛选栏 */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-64">
          <Select
            label={t("backups.snapshots.filterPolicy")}
            value={policyFilter}
            options={[
              { value: "__all__", label: t("backups.snapshots.allPolicies") },
              ...policies.map((p) => ({ value: p.id, label: p.name })),
            ]}
            onValueChange={setPolicyFilter}
          />
        </div>
        <Checkbox
          label={t("backups.snapshots.includeDeleted")}
          checked={includeDeleted}
          onCheckedChange={setIncludeDeleted}
        />
      </div>

      {snapshotsQ.error ? <InlineError error={snapshotsQ.error} /> : null}

      <DataTable
        rows={snapshots}
        columns={columns}
        rowKey={(s) => s.id}
        label={t("backups.snapshots.tableLabel")}
        empty={<EmptyState title={t("backups.snapshots.empty")} />}
      />

      {/* 离线恢复与演练 CLI 命令对话框（绝不在浏览器输入恢复私钥） */}
      <Dialog open={Boolean(drillSnap)} onOpenChange={(o) => !o && setDrillSnap(null)}>
        <DialogContent
          width="lg"
          title={t("backups.drill.dialogTitle")}
          description={t("backups.drill.dialogDesc")}
          footer={<Button type="button" onClick={() => setDrillSnap(null)}>{t("common.close")}</Button>}
        >
          {drillSnap ? (
            <div className="flex flex-col gap-4 text-xs">
              <div className="grid gap-2 rounded-lg bg-page/60 px-3.5 py-2.5 sm:grid-cols-2">
                <div className="flex flex-col gap-0.5">
                  <span className="text-fg-tertiary">{t("backups.drill.chainManifest")}</span>
                  <HashText value={drillSnap.manifest_sha256} size={16} />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-fg-tertiary">{t("backups.drill.chainPrev")}</span>
                  {drillSnap.prev_manifest_sha256 ? (
                    <HashText value={drillSnap.prev_manifest_sha256} size={16} />
                  ) : (
                    <span className="text-fg-secondary">{t("backups.drill.chainGenesis")}</span>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-medium text-fg">{t("backups.drill.verifyCmd")}</span>
                <div className="flex items-center justify-between gap-2 rounded-md border border-line-subtle bg-page px-3 py-2 font-mono text-2xs text-fg">
                  <code className="overflow-x-auto whitespace-nowrap">{verifyCmd}</code>
                  <CopyCmdButton text={verifyCmd} label={t("backups.drill.verifyCmd")} />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-medium text-fg">{t("backups.drill.reportCmd")}</span>
                <div className="flex items-center justify-between gap-2 rounded-md border border-line-subtle bg-page px-3 py-2 font-mono text-2xs text-fg">
                  <code className="overflow-x-auto whitespace-nowrap">{drillReportCmd}</code>
                  <CopyCmdButton text={drillReportCmd} label={t("backups.drill.reportCmd")} />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-medium text-fg">{t("backups.drill.restoreHubCmd")}</span>
                <div className="flex items-center justify-between gap-2 rounded-md border border-line-subtle bg-page px-3 py-2 font-mono text-2xs text-fg">
                  <code className="overflow-x-auto whitespace-nowrap">{restoreHubCmd}</code>
                  <CopyCmdButton text={restoreHubCmd} label={t("backups.drill.restoreHubCmd")} />
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <RecoveryKeyDialog
        open={rkDialog.open}
        mode={rkDialog.mode}
        onOpenChange={(open) => setRkDialog((prev) => ({ ...prev, open }))}
      />
    </div>
  );
}
