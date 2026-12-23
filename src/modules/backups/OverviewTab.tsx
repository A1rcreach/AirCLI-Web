import { useState } from "react";
import { HardDrive, KeyRound, Play, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { Badge, type BadgeTone } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { EmptyState } from "../../components/composite/EmptyState";
import { ActionButton } from "../../components/composite/ActionButton";
import { HashText } from "../../components/composite/HashText";
import { InlineError } from "../../components/composite/InlineError";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { formatBytes } from "../../i18n/format";
import { useI18n } from "../../i18n/i18n-context";
import { assertNever, type BackupRun, type HealthState, type RunState, type TriggerKind } from "./model";
import {
  useBackupPolicies,
  useBackupPolicyMutations,
  useBackupRuns,
  useBackupStatus,
  useRecoveryKeyStatus,
} from "./query";
import { RecoveryKeyDialog } from "./RecoveryKeyDialog";
import type { BackupsTab } from "./search";
import { unixSeconds } from "../../primitive/time";

export interface OverviewTabProps {
  readonly onSwitchTab: (tab: BackupsTab) => void;
}

function healthDotTone(health: HealthState): BadgeTone {
  switch (health) {
    case "healthy":
      return "success";
    case "unverified":
      return "neutral";
    case "degraded":
      return "danger";
    default:
      return assertNever(health);
  }
}

function runStateTone(state: RunState): BadgeTone {
  switch (state) {
    case "succeeded":
      return "success";
    case "failed":
      return "danger";
    case "running":
    case "pending":
      return "accent";
    case "cancelled":
    case "interrupted":
    case "skipped":
      return "neutral";
    default:
      return assertNever(state);
  }
}

function triggerLabelKey(kind: TriggerKind) {
  switch (kind) {
    case "scheduled":
      return "backups.trigger.scheduled" as const;
    case "manual":
      return "backups.trigger.manual" as const;
    case "verify":
      return "backups.trigger.verify" as const;
    default:
      return assertNever(kind);
  }
}

function runStateLabelKey(state: RunState) {
  switch (state) {
    case "pending":
      return "backups.runState.pending" as const;
    case "running":
      return "backups.runState.running" as const;
    case "succeeded":
      return "backups.runState.succeeded" as const;
    case "failed":
      return "backups.runState.failed" as const;
    case "cancelled":
      return "backups.runState.cancelled" as const;
    case "interrupted":
      return "backups.runState.interrupted" as const;
    case "skipped":
      return "backups.runState.skipped" as const;
    default:
      return assertNever(state);
  }
}

/** Tab 1：总览与 Hub 自备份（冷静中性的 Dormant 态 / 4 列黄金比例纯主墨色 Active KPI + Hub 自备份 + 近期运行 + Recovery Key）。 */
export function OverviewTab({ onSwitchTab }: OverviewTabProps) {
  const { t, locale, format } = useI18n();
  const statusQ = useBackupStatus();
  const policiesQ = useBackupPolicies();
  const runsQ = useBackupRuns({ limit: 15 });
  const rkQ = useRecoveryKeyStatus();
  const mutations = useBackupPolicyMutations();

  const [rkDialog, setRkDialog] = useState<{ open: boolean; mode: "init" | "rotate" }>({ open: false, mode: "init" });

  const status = statusQ.data;
  const policies = policiesQ.data ?? [];
  const runs = runsQ.data ?? [];
  const hubPolicies = policies.filter((p) => p.source_kind === "hub_control");
  const activeRk = rkQ.data?.active;

  const runColumns: Column<BackupRun>[] = [
    {
      key: "policy",
      header: t("backups.runs.col.policy"),
      cell: (row) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-fg">{row.policy_name || row.policy_id || "—"}</span>
          {row.state === "running" ? (
            <div className="mt-1 h-[2.5px] w-28 overflow-hidden rounded-full bg-line-subtle">
              <div className="h-full w-1/2 rounded-full bg-accent animate-breathe" />
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: "trigger",
      header: t("backups.runs.col.trigger"),
      cell: (row) => <Badge tone="neutral">{t(triggerLabelKey(row.trigger_kind))}</Badge>,
    },
    {
      key: "state",
      header: t("backups.runs.col.state"),
      cell: (row) => (
        <div className="flex flex-col gap-0.5">
          <Badge tone={runStateTone(row.state)} dot live={row.state === "running"}>
            {t(runStateLabelKey(row.state))}
          </Badge>
          {row.error_detail ? <span className="max-w-xs truncate text-2xs text-fg-tertiary">{row.error_detail}</span> : null}
        </div>
      ),
    },
    {
      key: "bytes",
      header: t("backups.runs.col.bytes"),
      cell: (row) => (
        <span className="font-mono text-xs tabular-nums text-fg-secondary">
          {row.bytes_written > 0 ? formatBytes(locale, row.bytes_written, "iec") : "—"}
        </span>
      ),
    },
    {
      key: "time",
      header: t("backups.runs.col.time"),
      cell: (row) => (
        <span className="font-mono text-xs tabular-nums text-fg-tertiary">
          {format.dateTime(unixSeconds(row.started_at ?? row.created_at))}
        </span>
      ),
    },
    {
      key: "actions",
      header: t("backups.runs.col.actions"),
      cell: (row) =>
        row.state === "running" || row.state === "pending" ? (
          <ActionButton
            op="backup.run.cancel"
            variant="ghost"
            size="sm"
            icon={<XCircle aria-hidden className="size-3.5" />}
            question={t("backups.runs.cancelConfirm", { id: row.id })}
            onRun={() => void mutations.cancelRun.run(row.id)}
          >
            {t("backups.runs.cancel")}
          </ActionButton>
        ) : (
          <span className="text-xs text-fg-tertiary">—</span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {statusQ.error ? <InlineError error={statusQ.error} /> : null}

      {/* Dormant 中性空态（零红橙告警色、完全静止圆点） vs Active 4 列黄金比例 KPI */}
      {status?.activation === "dormant" ? (
        <section
          aria-label={t("backups.dormant.title")}
          className="rounded-xl border border-line-subtle bg-raised/70 px-6 py-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex max-w-2xl flex-col gap-2">
              <div className="flex items-center gap-2">
                <Badge tone="neutral" dot>
                  {t("backups.dormant.badge")}
                </Badge>
                <h2 className="text-base font-medium text-fg">{t("backups.dormant.title")}</h2>
              </div>
              <p className="text-xs leading-relaxed text-fg-secondary">{t("backups.dormant.body")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!status.recovery_key_active ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={<KeyRound aria-hidden className="size-3.5" />}
                  onClick={() => setRkDialog({ open: true, mode: "init" })}
                >
                  {t("backups.dormant.ctaInitKey")}
                </Button>
              ) : null}
              <Button type="button" variant="secondary" size="sm" onClick={() => onSwitchTab("targets")}>
                {t("backups.dormant.ctaTarget")}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => onSwitchTab("policies")}>
                {t("backups.dormant.ctaPolicy")}
              </Button>
            </div>
          </div>
        </section>
      ) : status?.activation === "active" ? (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-line-subtle bg-raised/70 px-4 py-3.5">
            <div className="flex items-center justify-between text-xs text-fg-tertiary">
              <span>{t("backups.kpi.enabledPolicies")}</span>
              <HardDrive aria-hidden className="size-3.5" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-fg">
              {status.enabled_policies}
            </p>
            <p className="mt-1 text-2xs text-fg-tertiary">
              {t("backups.kpi.enabledPoliciesHint", {
                total: String(status.total_policies),
                targets: String(status.total_targets),
              })}
            </p>
          </div>

          <div className="rounded-xl border border-line-subtle bg-raised/70 px-4 py-3.5">
            <div className="flex items-center justify-between text-xs text-fg-tertiary">
              <span>{t("backups.kpi.health")}</span>
              <Badge tone={healthDotTone(status.health)} dot live={status.inflight_runs > 0}>
                {t(`backups.health.${status.health}`)}
              </Badge>
            </div>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-fg">
              {status.inflight_runs}
            </p>
            <p className="mt-1 text-2xs text-fg-tertiary">
              {status.inflight_runs > 0
                ? t("backups.kpi.inflight", { count: String(status.inflight_runs) })
                : t("backups.kpi.idle")}
            </p>
          </div>

          <div className="rounded-xl border border-line-subtle bg-raised/70 px-4 py-3.5">
            <div className="flex items-center justify-between text-xs text-fg-tertiary">
              <span>{t("backups.kpi.verifiedSnapshots")}</span>
              <ShieldCheck aria-hidden className="size-3.5" />
            </div>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-fg">
              {status.verified_snapshots}
            </p>
            <p className="mt-1 text-2xs text-fg-tertiary">
              {t("backups.kpi.verifiedSnapshotsHint", { total: String(status.total_snapshots) })}
            </p>
          </div>

          <div className="rounded-xl border border-line-subtle bg-raised/70 px-4 py-3.5">
            <div className="flex items-center justify-between text-xs text-fg-tertiary">
              <span>{t("backups.kpi.recoveryKey")}</span>
              <KeyRound aria-hidden className="size-3.5" />
            </div>
            <div className="mt-2">
              {status.recovery_key_active && status.recovery_key_fp ? (
                <HashText value={status.recovery_key_fp} size={12} />
              ) : (
                <span className="text-sm font-medium text-fg">{t("backups.kpi.recoveryKeyMissing")}</span>
              )}
            </div>
            <p className="mt-1.5 text-2xs text-fg-tertiary">
              {status.recovery_key_active ? t("backups.kpi.recoveryKeyActive") : t("backups.kpi.recoveryKeyMissing")}
            </p>
          </div>
        </section>
      ) : null}

      {/* Hub 控制面自备份 + Recovery Key 状态（发丝分隔组织，拒绝框套框） */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="flex flex-col gap-3 border-t border-line-subtle pt-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-medium text-fg">{t("backups.hub.title")}</h3>
              <p className="mt-0.5 text-xs text-fg-tertiary">{t("backups.hub.desc")}</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              icon={<RefreshCw aria-hidden className="size-3.5" />}
              onClick={() => {
                void statusQ.refetch();
                void policiesQ.refetch();
                void runsQ.refetch();
              }}
            >
              {t("backups.refresh")}
            </Button>
          </div>

          {hubPolicies.length === 0 ? (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-page/60 px-3.5 py-3 text-xs text-fg-secondary">
              <span>{t("backups.hub.noPolicy")}</span>
              <Button type="button" variant="secondary" size="sm" onClick={() => onSwitchTab("policies")}>
                {t("backups.hub.createPolicy")}
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-line-subtle">
              {hubPolicies.map((pol) => (
                <li key={pol.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-fg">{pol.name}</span>
                      <Badge tone={pol.enabled ? "success" : "neutral"} dot>
                        {pol.enabled ? t("backups.status.enabled") : t("backups.status.disabled")}
                      </Badge>
                    </div>
                    <span className="font-mono text-2xs text-fg-tertiary">
                      {pol.schedule_expr} ({pol.timezone})
                    </span>
                  </div>
                  <ActionButton
                    op="backup.run.start"
                    variant="secondary"
                    size="sm"
                    icon={<Play aria-hidden className="size-3.5" />}
                    onRun={() => void mutations.startRun.run(pol.id)}
                  >
                    {t("backups.hub.runNow")}
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-3 border-t border-line-subtle pt-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-medium text-fg">{t("backups.rk.title")}</h3>
              <p className="mt-0.5 text-xs text-fg-tertiary">{t("backups.rk.boundaryBody")}</p>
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
          </div>

          {activeRk ? (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-page/60 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <Badge tone="success" dot>{t("backups.rk.activeBadge")}</Badge>
                <HashText value={activeRk.fingerprint} size={16} />
              </div>
              <span className="font-mono text-2xs text-fg-tertiary">
                {format.dateTime(unixSeconds(activeRk.created_at))}
              </span>
            </div>
          ) : (
            <p className="text-xs text-fg-secondary">{t("backups.rk.none")}</p>
          )}
        </section>
      </div>

      {/* 近期运行记录 */}
      <section className="flex flex-col gap-3 border-t border-line-subtle pt-4">
        <h3 className="text-sm font-medium text-fg">{t("backups.runs.title")}</h3>
        <DataTable
          rows={runs}
          columns={runColumns}
          rowKey={(r) => r.id}
          label={t("backups.runs.tableLabel")}
          empty={<EmptyState title={t("backups.runs.empty")} />}
        />
      </section>

      <RecoveryKeyDialog
        open={rkDialog.open}
        mode={rkDialog.mode}
        onOpenChange={(open) => setRkDialog((prev) => ({ ...prev, open }))}
      />
    </div>
  );
}
