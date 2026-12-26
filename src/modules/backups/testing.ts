import {
  decodeBackupPolicy,
  decodeBackupTarget,
  type BackupPolicy,
  type BackupPolicyPreview,
  type BackupRecoveryKey,
  type BackupRecoveryKeyInit,
  type BackupRecoveryKeyStatus,
  type BackupRun,
  type BackupSnapshot,
  type BackupStatus,
  type BackupTarget,
  type BackupTargetProbe,
} from "./model";
import type { BackupsSource } from "./source";

export interface TestBackupsData {
  status?: BackupStatus;
  targets?: BackupTarget[];
  policies?: BackupPolicy[];
  runs?: BackupRun[];
  snapshots?: BackupSnapshot[];
  recoveryKey?: BackupRecoveryKeyStatus;
  probeResult?: BackupTargetProbe;
  previewResult?: BackupPolicyPreview;
}

const DEFAULT_DORMANT_STATUS: BackupStatus = {
  activation: "dormant",
  health: null,
  enabled_policies: 0,
  total_policies: 0,
  total_targets: 0,
  total_snapshots: 0,
  verified_snapshots: 0,
  inflight_runs: 0,
  recovery_key_active: false,
  installation_id: "inst-test-001",
};

export function createTestBackupsSource(data: TestBackupsData = {}): BackupsSource & { calls: string[] } {
  const calls: string[] = [];
  const must = <T,>(v: T | undefined, msg: string): T => { if (v === undefined) throw new Error(msg); return v; };
  let targets: BackupTarget[] = [...(data.targets ?? [])];
  let policies: BackupPolicy[] = [...(data.policies ?? [])];
  let runs: BackupRun[] = [...(data.runs ?? [])];
  let snapshots: BackupSnapshot[] = [...(data.snapshots ?? [])];
  let recoveryKey: BackupRecoveryKeyStatus = data.recoveryKey ?? { keys: [] };
  let statusOverride: BackupStatus | undefined = data.status;

  function computeStatus(): BackupStatus {
    if (statusOverride) return statusOverride;
    const enabledPolicies = policies.filter((p) => p.enabled && targets.some((t) => t.id === p.target_id && t.enabled)).length;
    const verified = snapshots.filter((s) => !s.deleted_at && (s.verify_state === "verified_integrity" || s.verify_state === "verified_restore")).length;
    const base = {
      enabled_policies: enabledPolicies,
      total_policies: policies.length,
      total_targets: targets.length,
      total_snapshots: snapshots.filter((s) => !s.deleted_at).length,
      verified_snapshots: verified,
      inflight_runs: runs.filter((r) => r.state === "running" || r.state === "pending").length,
      recovery_key_active: Boolean(recoveryKey.active),
      recovery_key_fp: recoveryKey.active?.fingerprint,
      installation_id: DEFAULT_DORMANT_STATUS.installation_id,
    };
    if (enabledPolicies === 0 && base.inflight_runs === 0) {
      return { ...base, activation: "dormant", health: null };
    }
    return { ...base, activation: "active", health: verified > 0 ? "healthy" : "unverified" };
  }

  return {
    calls,
    async status() {
      return computeStatus();
    },
    async targets() {
      return targets;
    },
    async createTarget(params) {
      if (typeof params.enabled !== "boolean") {
        throw new Error("backup.target.create requires explicit boolean enabled");
      }
      calls.push(`target.create ${params.name} enabled=${String(params.enabled)}`);
      const created = decodeBackupTarget({
        id: `tgt-${targets.length + 1}`,
        name: params.name,
        kind: params.kind,
        node_id: params.node_id,
        config: params.config,
        secret_set: Boolean(params.secret),
        target_key_set: params.generate_target_key,
        transfer_mode: params.transfer_mode,
        network_scope: params.network_scope,
        conditional_create: params.conditional_create,
        retention_lock: params.retention_lock,
        enabled: params.enabled,
        probe_state: "unprobed",
        probe_detail: "",
        created_by: "admin",
        created_at: 1_766_000_000,
        updated_at: 1_766_000_000,
      });
      targets = [created, ...targets];
      statusOverride = undefined;
      return created;
    },
    async updateTarget(params) {
      if (typeof params.enabled !== "boolean") {
        throw new Error("backup.target.update requires explicit boolean enabled");
      }
      calls.push(`target.update ${params.id} ${params.secret_action} enabled=${String(params.enabled)}`);
      const idx = targets.findIndex((t) => t.id === params.id);
      const prev = targets[idx];
      if (!prev) throw new Error("target not found");
      const updated = decodeBackupTarget({
        ...prev,
        name: params.name,
        config: params.config,
        secret_set: params.secret_action === "replace" ? true : prev.secret_set,
        transfer_mode: params.transfer_mode,
        network_scope: params.network_scope,
        conditional_create: params.conditional_create,
        retention_lock: params.retention_lock,
        enabled: params.enabled,
        updated_at: prev.updated_at + 1,
      });
      targets = targets.map((t) => (t.id === params.id ? updated : t));
      statusOverride = undefined;
      return updated;
    },
    async deleteTarget(id) {
      calls.push(`target.delete ${id}`);
      targets = targets.filter((t) => t.id !== id);
      statusOverride = undefined;
    },
    async probeTarget(id) {
      calls.push(`target.probe ${id}`);
      const res: BackupTargetProbe = data.probeResult ?? {
        target_id: id,
        reachable: true,
        conditional_create_supported: true,
        object_lock_supported: true,
        fsync_supported: false,
        probe_state: "passed",
        detail: "ok",
        probed_at: 1_766_000_100,
      };
      targets = targets.map((t) => (t.id === id ? { ...t, probe_state: res.reachable ? "passed" : "failed", probe_detail: res.detail, probed_at: res.probed_at } : t));
      return res;
    },

    async policies() {
      return policies;
    },
    async createPolicy(params) {
      calls.push(`policy.create ${params.name}`);
      const created = decodeBackupPolicy({
        id: `pol-${policies.length + 1}`,
        name: params.name,
        source_kind: params.source_kind,
        node_id: params.node_id,
        source_spec: params.source_spec,
        target_id: params.target_id,
        schedule_expr: params.schedule_expr,
        timezone: params.timezone,
        misfire_policy: params.misfire_policy,
        retention: params.retention,
        verify_schedule_expr: params.verify_schedule_expr,
        restore_drill_days: params.restore_drill_days ?? 30,
        failure_alert_threshold: params.failure_alert_threshold ?? 2,
        enabled: params.enabled ?? false,
        consecutive_failures: 0,
        chain_head_sha256: "",
        created_by: "admin",
        created_at: 1_766_000_000,
        updated_at: 1_766_000_000,
      });
      policies = [created, ...policies];
      statusOverride = undefined;
      return created;
    },
    async updatePolicy(params) {
      calls.push(`policy.update ${params.id}`);
      const prev = policies.find((p) => p.id === params.id);
      if (!prev) throw new Error("policy not found");
      const updated = decodeBackupPolicy({
        ...prev,
        name: params.name,
        source_spec: params.source_spec,
        target_id: params.target_id,
        schedule_expr: params.schedule_expr,
        timezone: params.timezone,
        misfire_policy: params.misfire_policy,
        retention: params.retention,
        verify_schedule_expr: params.verify_schedule_expr,
        restore_drill_days: params.restore_drill_days ?? prev.restore_drill_days,
        failure_alert_threshold: params.failure_alert_threshold ?? prev.failure_alert_threshold,
        enabled: params.enabled ?? prev.enabled,
        updated_at: prev.updated_at + 1,
      });
      policies = policies.map((p) => (p.id === params.id ? updated : p));
      statusOverride = undefined;
      return updated;
    },
    async enablePolicy(id) {
      calls.push(`policy.enable ${id}`);
      policies = policies.map((p) => (p.id === id ? { ...p, enabled: true } : p));
      statusOverride = undefined;
      return must(policies.find((p) => p.id === id), "policy not found");
    },
    async disablePolicy(id) {
      calls.push(`policy.disable ${id}`);
      policies = policies.map((p) => (p.id === id ? { ...p, enabled: false } : p));
      statusOverride = undefined;
      return must(policies.find((p) => p.id === id), "policy not found");
    },
    async deletePolicy(id) {
      calls.push(`policy.delete ${id}`);
      policies = policies.filter((p) => p.id !== id);
      statusOverride = undefined;
    },
    async previewPolicy(id) {
      calls.push(`policy.preview ${id}`);
      return data.previewResult ?? {
        policy_id: id,
        next_runs: [1_766_100_000, 1_766_186_400, 1_766_272_800, 1_766_359_200, 1_766_445_600],
        keep_ids: snapshots.filter((s) => s.policy_id === id).map((s) => s.id),
        delete_ids: [],
      };
    },

    async runs(params) {
      return params?.policy_id ? runs.filter((r) => r.policy_id === params.policy_id) : runs;
    },
    async startRun(policyId) {
      calls.push(`run.start ${policyId}`);
      const pol = policies.find((p) => p.id === policyId);
      const run: BackupRun = {
        id: `run-${runs.length + 1}`,
        policy_id: policyId,
        policy_name: pol?.name ?? policyId,
        trigger_kind: "manual",
        state: "running",
        cancel_requested: false,
        started_at: 1_766_000_200,
        bytes_written: 0,
        error_code: "",
        error_detail: "",
        created_at: 1_766_000_200,
      };
      runs = [run, ...runs];
      return run;
    },
    async cancelRun(id) {
      calls.push(`run.cancel ${id}`);
      runs = runs.map((r) => (r.id === id ? { ...r, cancel_requested: true, state: "cancelled" } : r));
    },

    async snapshots(params) {
      return snapshots.filter((s) => {
        if (params?.policy_id && s.policy_id !== params.policy_id) return false;
        if (!params?.include_deleted && s.deleted_at) return false;
        return true;
      });
    },
    async verifySnapshot(id) {
      calls.push(`snapshot.verify ${id}`);
      snapshots = snapshots.map((s) => (s.id === id ? { ...s, verify_state: "verified_integrity", verified_at: 1_766_000_500 } : s));
      return must(snapshots.find((s) => s.id === id), "snapshot not found");
    },
    async pinSnapshot(id) {
      calls.push(`snapshot.pin ${id}`);
      snapshots = snapshots.map((s) => (s.id === id ? { ...s, pinned: true } : s));
      return must(snapshots.find((s) => s.id === id), "snapshot not found");
    },
    async unpinSnapshot(id) {
      calls.push(`snapshot.unpin ${id}`);
      snapshots = snapshots.map((s) => (s.id === id ? { ...s, pinned: false } : s));
      return must(snapshots.find((s) => s.id === id), "snapshot not found");
    },
    async deleteSnapshot(id) {
      calls.push(`snapshot.delete ${id}`);
      snapshots = snapshots.map((s) => (s.id === id ? { ...s, deleted_at: 1_766_000_600 } : s));
    },
    async reportDrill(params) {
      calls.push(`snapshot.drill ${params.id} ${params.passed}`);
      snapshots = snapshots.map((s) =>
        s.id === params.id ? { ...s, verify_state: params.passed ? "verified_restore" : "verify_failed", verified_at: 1_766_000_700 } : s,
      );
      return must(snapshots.find((s) => s.id === params.id), "snapshot not found");
    },

    async recoveryKeyStatus() {
      return recoveryKey;
    },
    async initRecoveryKey(params) {
      calls.push(`recovery_key.init ${params.format}`);
      const res: BackupRecoveryKeyInit = {
        pending_id: "pend-rk-1",
        fingerprint: "a1b2c3d4e5f60708",
        confirm_hint: "e5f60708",
        carrier: params.format === "mnemonic"
          ? "abandon ability able about above absent absorb abstract absurd abuse access accident account accuse achieve acid acoustic acquire across act action actor actress actual"
          : "airk1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq9v7x4k",
        previous_snapshots: 0,
      };
      return res;
    },
    async rotateRecoveryKey(params) {
      calls.push(`recovery_key.rotate ${params.format}`);
      return {
        pending_id: "pend-rk-2",
        fingerprint: "1122334455667788",
        confirm_hint: "55667788",
        carrier: params.format === "mnemonic"
          ? "zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo buddy"
          : "airk1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq8h4m2n",
        previous_key_fp: recoveryKey.active?.fingerprint,
        previous_snapshots: snapshots.length,
      };
    },
    async confirmRecoveryKey(params) {
      calls.push(`recovery_key.confirm ${params.pending_id} ${params.code}`);
      const next: BackupRecoveryKey = {
        id: `rk-${recoveryKey.keys.length + 1}`,
        fingerprint: params.pending_id === "pend-rk-2" ? "1122334455667788" : "a1b2c3d4e5f60708",
        active: true,
        snapshot_count: 0,
        created_by: "admin",
        created_at: 1_766_000_800,
      };
      recoveryKey = {
        active: next,
        keys: [next, ...recoveryKey.keys.map((k) => ({ ...k, active: false }))],
      };
      statusOverride = undefined;
      return next;
    },
  };
}
