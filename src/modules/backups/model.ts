import type {
  BackupPolicyInfo,
  BackupPolicyPreviewResult,
  BackupRecoveryKeyInfo,
  BackupRecoveryKeyInitResult,
  BackupRecoveryKeyStatusResult,
  BackupRunInfo,
  BackupSnapshotInfo,
  BackupStatusResult,
  BackupTargetInfo,
  BackupTargetProbeResult,
} from "../../contract/contract";
import type { RetentionPolicy } from "../../primitive/retention";
import { includesLiteral } from "../../primitive/includes-literal";

export function assertNever(x: never): never {
  throw new Error(`unexpected value: ${String(x)}`);
}

export const TARGET_KINDS = ["s3", "sftp", "filesystem"] as const;
export type TargetKind = (typeof TARGET_KINDS)[number];

export const TRANSFER_MODES = ["hub_relay", "direct"] as const;
export type TransferMode = (typeof TRANSFER_MODES)[number];

export const NETWORK_SCOPES = ["public", "private_allowed"] as const;
export type NetworkScope = (typeof NETWORK_SCOPES)[number];

export const CONDITIONAL_CREATE_MODES = ["required", "unsupported"] as const;
export type ConditionalCreate = (typeof CONDITIONAL_CREATE_MODES)[number];

export const PROBE_STATES = ["unprobed", "passed", "failed"] as const;
export type ProbeState = (typeof PROBE_STATES)[number];

export const SOURCE_KINDS = ["hub_control", "service_docker", "service_systemd_dir", "host_paths"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export const MISFIRE_POLICIES = ["skip", "run_once"] as const;
export type MisfirePolicy = (typeof MISFIRE_POLICIES)[number];

export const TRIGGER_KINDS = ["scheduled", "manual", "verify"] as const;
export type TriggerKind = (typeof TRIGGER_KINDS)[number];

export const RUN_STATES = ["pending", "running", "succeeded", "failed", "cancelled", "interrupted", "skipped"] as const;
export type RunState = (typeof RUN_STATES)[number];

export const VERIFY_STATES = ["unverified", "verified_integrity", "verified_restore", "verify_failed"] as const;
export type VerifyState = (typeof VERIFY_STATES)[number];

export const ENVELOPE_KINDS = ["recovery_x25519", "target_key"] as const;
export type EnvelopeKind = (typeof ENVELOPE_KINDS)[number];

export const RETENTION_LOCK_MODES = ["none", "s3_object_lock", "provider_managed"] as const;
export type RetentionLockMode = (typeof RETENTION_LOCK_MODES)[number];

export const RECOVERY_KEY_FORMATS = ["bech32", "mnemonic"] as const;
export type RecoveryKeyFormat = (typeof RECOVERY_KEY_FORMATS)[number];

export type HealthState = "healthy" | "unverified" | "degraded";

export interface BackupStatusBase {
  readonly enabled_policies: number;
  readonly total_policies: number;
  readonly total_targets: number;
  readonly total_snapshots: number;
  readonly verified_snapshots: number;
  readonly inflight_runs: number;
  readonly recovery_key_active: boolean;
  readonly recovery_key_fp?: string;
  readonly installation_id: string;
}

export type BackupStatus =
  | (BackupStatusBase & { readonly activation: "dormant"; readonly health: null })
  | (BackupStatusBase & { readonly activation: "active"; readonly health: HealthState });

export interface S3TargetConfig {
  readonly endpoint: string;
  readonly bucket: string;
  readonly region: string;
  readonly prefix: string;
  readonly addressing: "virtual" | "path";
}

export interface SftpTargetConfig {
  readonly host: string;
  readonly port: number;
  readonly username: string;
  readonly path: string;
  readonly prefix: string;
  readonly host_key_pins: readonly string[];
  readonly auth: "private_key" | "password";
}

export interface FilesystemTargetConfig {
  readonly path: string;
  readonly prefix: string;
}

export type RetentionLockConfig =
  | { readonly mode: "none" }
  | { readonly mode: "s3_object_lock"; readonly lock_mode: "governance" | "compliance"; readonly days: number }
  | { readonly mode: "provider_managed" };

interface BackupTargetBase {
  readonly id: string;
  readonly name: string;
  readonly node_id?: string;
  readonly secret_set: boolean;
  readonly target_key_set: boolean;
  readonly transfer_mode: TransferMode;
  readonly network_scope: NetworkScope;
  readonly conditional_create: ConditionalCreate;
  readonly retention_lock: RetentionLockConfig;
  readonly enabled: boolean;
  readonly probe_state: ProbeState;
  readonly probe_detail: string;
  readonly probed_at?: number;
  readonly created_by: string;
  readonly created_at: number;
  readonly updated_at: number;
}

export type BackupTarget =
  | (BackupTargetBase & { readonly kind: "s3"; readonly config: S3TargetConfig })
  | (BackupTargetBase & { readonly kind: "sftp"; readonly config: SftpTargetConfig })
  | (BackupTargetBase & { readonly kind: "filesystem"; readonly config: FilesystemTargetConfig });

export interface SourceSpec {
  readonly service_name?: string;
  readonly mounts?: readonly string[];
  readonly paths?: readonly string[];
}

export interface BackupPolicy {
  readonly id: string;
  readonly name: string;
  readonly source_kind: SourceKind;
  readonly node_id?: string;
  readonly source_spec: SourceSpec;
  readonly target_id: string;
  readonly schedule_expr: string;
  readonly timezone: string;
  readonly misfire_policy: MisfirePolicy;
  readonly retention: RetentionPolicy;
  readonly verify_schedule_expr?: string;
  readonly restore_drill_days: number;
  readonly failure_alert_threshold: number;
  readonly enabled: boolean;
  readonly next_run_at?: number;
  readonly next_verify_at?: number;
  readonly last_run_at?: number;
  readonly consecutive_failures: number;
  readonly chain_head_sha256: string;
  readonly created_by: string;
  readonly created_at: number;
  readonly updated_at: number;
}

export interface BackupRun {
  readonly id: string;
  readonly policy_id?: string;
  readonly policy_name: string;
  readonly node_id?: string;
  readonly trigger_kind: TriggerKind;
  readonly scheduled_for?: number;
  readonly state: RunState;
  readonly cancel_requested: boolean;
  readonly started_at?: number;
  readonly finished_at?: number;
  readonly bytes_written: number;
  readonly error_code: string;
  readonly error_detail: string;
  readonly created_at: number;
}

export interface BackupSnapshot {
  readonly id: string;
  readonly policy_id: string;
  readonly target_id: string;
  readonly run_id: string;
  readonly object_key: string;
  readonly manifest_key: string;
  readonly manifest_sha256: string;
  readonly prev_manifest_sha256: string;
  readonly ciphertext_sha256: string;
  readonly ciphertext_bytes: number;
  readonly envelope_kind: EnvelopeKind;
  readonly recovery_key_fp?: string;
  readonly verify_state: VerifyState;
  readonly verified_at?: number;
  readonly pinned: boolean;
  readonly created_at: number;
  readonly deleted_at?: number;
  readonly tombstone_key?: string;
}

export type BackupRecoveryKey = BackupRecoveryKeyInfo;
export type BackupRecoveryKeyStatus = BackupRecoveryKeyStatusResult;
export type BackupRecoveryKeyInit = BackupRecoveryKeyInitResult;
export type BackupTargetProbe = BackupTargetProbeResult;
export type BackupPolicyPreview = BackupPolicyPreviewResult;

function requireEnum<T extends string>(value: string, allowed: readonly T[], field: string): T {
  if (includesLiteral(allowed, value)) return value;
  throw new Error(`unknown ${field}: "${value}"`);
}

function asRecord(value: unknown, field: string): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  throw new Error(`expected object for ${field}`);
}

function requireString(v: unknown, field: string): string {
  if (typeof v === "string") return v;
  throw new Error(`expected string for ${field}`);
}

function requireInt(
  v: unknown,
  field: string,
  bounds?: { readonly min?: number; readonly max?: number },
): number {
  if (typeof v !== "number" || !Number.isInteger(v)) {
    throw new Error(`expected integer for ${field}`);
  }
  if (bounds?.min !== undefined && v < bounds.min) {
    throw new Error(`${field} must be >= ${bounds.min}, got ${v}`);
  }
  if (bounds?.max !== undefined && v > bounds.max) {
    throw new Error(`${field} must be <= ${bounds.max}, got ${v}`);
  }
  return v;
}

function requirePort(v: unknown, field: string): number {
  return requireInt(v, field, { min: 1, max: 65535 });
}

function requireStringArray(v: unknown, field: string): readonly string[] {
  if (!Array.isArray(v)) {
    throw new Error(`expected string[] for ${field}`);
  }
  return v.map((item, idx) => requireString(item, `${field}[${idx}]`));
}

/** Go nil `[]string`（无 omitempty）序列化为 JSON `null`；仅此契约字段允许 `null -> []`，其余非法类型一律 fail-closed。 */
function requireStringArrayOrNull(v: unknown, field: string): readonly string[] {
  if (v === null) return [];
  return requireStringArray(v, field);
}

/**
 * 后端 Go 结构体字段无 omitempty 时零值也会输出；但配置/策略 JSON 按用户提交原文落库，
 * 允许省略带零值语义的字段。仅 undefined 归一为零值，出现的值仍按原类型与边界严格校验。
 */
function optionalStringOrEmpty(v: unknown, field: string): string {
  if (v === undefined) return "";
  return requireString(v, field);
}

function optionalNonNegativeIntOrZero(v: unknown, field: string): number {
  if (v === undefined) return 0;
  return requireInt(v, field, { min: 0 });
}

function optionalString(v: unknown, field: string): string | undefined {
  if (v === undefined || v === null) return undefined;
  return requireString(v, field);
}

function optionalStringArray(v: unknown, field: string): readonly string[] | undefined {
  if (v === undefined || v === null) return undefined;
  return requireStringArray(v, field);
}

export function decodeBackupStatus(raw: BackupStatusResult): BackupStatus {
  const base: BackupStatusBase = {
    enabled_policies: raw.enabled_policies,
    total_policies: raw.total_policies,
    total_targets: raw.total_targets,
    total_snapshots: raw.total_snapshots,
    verified_snapshots: raw.verified_snapshots,
    inflight_runs: raw.inflight_runs,
    recovery_key_active: raw.recovery_key_active,
    recovery_key_fp: raw.recovery_key_fp ?? undefined,
    installation_id: raw.installation_id,
  };
  if (raw.activation === "dormant") {
    return { ...base, activation: "dormant", health: null };
  }
  if (raw.activation === "active") {
    const health = requireEnum(raw.health ?? "", ["healthy", "unverified", "degraded"] as const, "backup.status.health");
    return { ...base, activation: "active", health };
  }
  throw new Error(`unknown backup.status.activation: "${raw.activation}"`);
}

function decodeRetentionLock(raw: unknown): RetentionLockConfig {
  const obj = asRecord(raw, "retention_lock");
  const mode = requireEnum(requireString(obj.mode, "retention_lock.mode"), RETENTION_LOCK_MODES, "retention_lock.mode");
  if (mode === "none") return { mode: "none" };
  if (mode === "provider_managed") return { mode: "provider_managed" };
  const lockMode = requireEnum(
    requireString(obj.lock_mode, "retention_lock.lock_mode"),
    ["governance", "compliance"] as const,
    "retention_lock.lock_mode",
  );
  return {
    mode: "s3_object_lock",
    lock_mode: lockMode,
    days: requireInt(obj.days, "retention_lock.days", { min: 1 }),
  };
}

export function decodeBackupTarget(raw: BackupTargetInfo): BackupTarget {
  const kind = requireEnum(raw.kind, TARGET_KINDS, "target.kind");
  const base: BackupTargetBase = {
    id: raw.id,
    name: raw.name,
    node_id: raw.node_id ?? undefined,
    secret_set: raw.secret_set,
    target_key_set: raw.target_key_set,
    transfer_mode: requireEnum(raw.transfer_mode, TRANSFER_MODES, "target.transfer_mode"),
    network_scope: requireEnum(raw.network_scope, NETWORK_SCOPES, "target.network_scope"),
    conditional_create: requireEnum(raw.conditional_create, CONDITIONAL_CREATE_MODES, "target.conditional_create"),
    retention_lock: decodeRetentionLock(raw.retention_lock),
    enabled: raw.enabled,
    probe_state: requireEnum(raw.probe_state, PROBE_STATES, "target.probe_state"),
    probe_detail: raw.probe_detail ?? "",
    probed_at: raw.probed_at ?? undefined,
    created_by: raw.created_by,
    created_at: raw.created_at,
    updated_at: raw.updated_at,
  };
  const cfg = asRecord(raw.config, "target.config");
  switch (kind) {
    case "s3": {
      const addressing = requireEnum(
        requireString(cfg.addressing, "s3.addressing"),
        ["virtual", "path"] as const,
        "s3.addressing",
      );
      return {
        ...base,
        kind: "s3",
        config: {
          endpoint: requireString(cfg.endpoint, "s3.endpoint"),
          bucket: requireString(cfg.bucket, "s3.bucket"),
          region: requireString(cfg.region, "s3.region"),
          prefix: optionalStringOrEmpty(cfg.prefix, "s3.prefix"),
          addressing,
        },
      };
    }
    case "sftp": {
      const auth = requireEnum(
        requireString(cfg.auth, "sftp.auth"),
        ["private_key", "password"] as const,
        "sftp.auth",
      );
      return {
        ...base,
        kind: "sftp",
        config: {
          host: requireString(cfg.host, "sftp.host"),
          port: requirePort(cfg.port, "sftp.port"),
          username: requireString(cfg.username, "sftp.username"),
          path: requireString(cfg.path, "sftp.path"),
          prefix: optionalStringOrEmpty(cfg.prefix, "sftp.prefix"),
          host_key_pins: requireStringArrayOrNull(cfg.host_key_pins, "sftp.host_key_pins"),
          auth,
        },
      };
    }
    case "filesystem":
      return {
        ...base,
        kind: "filesystem",
        config: {
          path: requireString(cfg.path, "filesystem.path"),
          prefix: optionalStringOrEmpty(cfg.prefix, "filesystem.prefix"),
        },
      };
    default:
      return assertNever(kind);
  }
}

export function decodeBackupPolicy(raw: BackupPolicyInfo): BackupPolicy {
  const sourceKind = requireEnum(raw.source_kind, SOURCE_KINDS, "policy.source_kind");
  const misfire = requireEnum(raw.misfire_policy, MISFIRE_POLICIES, "policy.misfire_policy");
  const specObj = asRecord(raw.source_spec, "policy.source_spec");
  const retObj = asRecord(raw.retention, "policy.retention");
  return {
    id: raw.id,
    name: raw.name,
    source_kind: sourceKind,
    node_id: raw.node_id ?? undefined,
    source_spec: {
      service_name: optionalString(specObj.service_name, "policy.source_spec.service_name"),
      mounts: optionalStringArray(specObj.mounts, "policy.source_spec.mounts"),
      paths: optionalStringArray(specObj.paths, "policy.source_spec.paths"),
    },
    target_id: raw.target_id,
    schedule_expr: raw.schedule_expr,
    timezone: raw.timezone,
    misfire_policy: misfire,
    retention: {
      keep_last: requireInt(retObj.keep_last, "policy.retention.keep_last", { min: 1 }),
      hourly: optionalNonNegativeIntOrZero(retObj.hourly, "policy.retention.hourly"),
      daily: optionalNonNegativeIntOrZero(retObj.daily, "policy.retention.daily"),
      weekly: optionalNonNegativeIntOrZero(retObj.weekly, "policy.retention.weekly"),
      monthly: optionalNonNegativeIntOrZero(retObj.monthly, "policy.retention.monthly"),
      yearly: optionalNonNegativeIntOrZero(retObj.yearly, "policy.retention.yearly"),
      max_age_days: optionalNonNegativeIntOrZero(retObj.max_age_days, "policy.retention.max_age_days"),
      min_keep: requireInt(retObj.min_keep, "policy.retention.min_keep", { min: 1 }),
    },
    verify_schedule_expr: raw.verify_schedule_expr ?? undefined,
    restore_drill_days: raw.restore_drill_days,
    failure_alert_threshold: raw.failure_alert_threshold,
    enabled: raw.enabled,
    next_run_at: raw.next_run_at ?? undefined,
    next_verify_at: raw.next_verify_at ?? undefined,
    last_run_at: raw.last_run_at ?? undefined,
    consecutive_failures: raw.consecutive_failures,
    chain_head_sha256: raw.chain_head_sha256 ?? "",
    created_by: raw.created_by,
    created_at: raw.created_at,
    updated_at: raw.updated_at,
  };
}

export function decodeBackupRun(raw: BackupRunInfo): BackupRun {
  return {
    id: raw.id,
    policy_id: raw.policy_id ?? undefined,
    policy_name: raw.policy_name,
    node_id: raw.node_id ?? undefined,
    trigger_kind: requireEnum(raw.trigger_kind, TRIGGER_KINDS, "run.trigger_kind"),
    scheduled_for: raw.scheduled_for ?? undefined,
    state: requireEnum(raw.state, RUN_STATES, "run.state"),
    cancel_requested: raw.cancel_requested,
    started_at: raw.started_at ?? undefined,
    finished_at: raw.finished_at ?? undefined,
    bytes_written: raw.bytes_written,
    error_code: raw.error_code ?? "",
    error_detail: raw.error_detail ?? "",
    created_at: raw.created_at,
  };
}

export function decodeBackupSnapshot(raw: BackupSnapshotInfo): BackupSnapshot {
  return {
    id: raw.id,
    policy_id: raw.policy_id,
    target_id: raw.target_id,
    run_id: raw.run_id,
    object_key: raw.object_key,
    manifest_key: raw.manifest_key,
    manifest_sha256: raw.manifest_sha256,
    prev_manifest_sha256: raw.prev_manifest_sha256 ?? "",
    ciphertext_sha256: raw.ciphertext_sha256,
    ciphertext_bytes: raw.ciphertext_bytes,
    envelope_kind: requireEnum(raw.envelope_kind, ENVELOPE_KINDS, "snapshot.envelope_kind"),
    recovery_key_fp: raw.recovery_key_fp ?? undefined,
    verify_state: requireEnum(raw.verify_state, VERIFY_STATES, "snapshot.verify_state"),
    verified_at: raw.verified_at ?? undefined,
    pinned: raw.pinned,
    created_at: raw.created_at,
    deleted_at: raw.deleted_at ?? undefined,
    tombstone_key: raw.tombstone_key ?? undefined,
  };
}

/**
 * 过滤某策略可绑定的存储目标（对齐后端 ValidatePolicyTargetOwnership 与 ValidateTargetSharing）：
 * - filesystem + direct 归属特定 Spoke 节点：仅同节点非 hub_control 策略可绑定；
 * - filesystem + hub_relay 归属 Hub 本机目录：目标不可带 node_id；
 * - s3 / sftp 目标不带 node_id，对 hub_control 与 Spoke 策略均放行（跨策略共享冲突交由服务端裁决）。
 */
export function isTargetCompatibleWithPolicy(
  target: BackupTarget,
  sourceKind: SourceKind,
  policyNodeId: string | undefined,
): boolean {
  if (target.kind === "filesystem") {
    if (target.transfer_mode === "direct") {
      if (sourceKind === "hub_control") return false;
      return Boolean(policyNodeId) && target.node_id === policyNodeId;
    }
    return !target.node_id;
  }
  return !target.node_id;
}

/** 离线校验解密沙箱演练 CLI 命令（纯离线执行，绝不在浏览器接收恢复私钥）。 */
export function buildOfflineVerifyCommand(
  snapshotId: string,
  targetUri = "file:///path/to/target",
  format: RecoveryKeyFormat = "bech32",
): string {
  const flag = format === "mnemonic" ? "--mnemonic-stdin" : "--recovery-key-file ./aircreach-recovery.key";
  return `airctl backup verify ${snapshotId} --from ${targetUri} ${flag}`;
}

/** 手动向 Hub 上报离线恢复演练结果（写入 verified_restore）的 CLI 命令。 */
export function buildDrillReportCommand(snapshotId: string): string {
  return `airctl backup snapshot drill report ${snapshotId} --passed`;
}

/** 离线 Hub 裸机恢复 CLI 命令。 */
export function buildRestoreHubCommand(snapshotId: string, targetUri = "file:///path/to/target"): string {
  return `airctl backup restore-hub --from ${targetUri} --snapshot ${snapshotId} --recovery-key-file ./aircreach-recovery.key --drill-only`;
}

/** Recovery Key 载体格式互转 CLI 命令。 */
export function buildRecoveryKeyConvertCommand(): string {
  return "airctl backup recovery-key convert --in ./aircreach-recovery.key --to mnemonic";
}

/** 使用 Argon2id 口令对离线 Recovery Key 载体进行二次封装（生成 airkp1:）的 CLI 命令。 */
export function buildRecoveryKeyPassphraseCliCommand(): string {
  return "airctl backup recovery-key convert --in ./aircreach-recovery.key --to protected --protect-passphrase-file ./passphrase.txt --out ./aircreach-recovery.airkp1.key";
}
