import { describe, expect, it } from "vitest";
import {
  buildDrillReportCommand,
  buildOfflineVerifyCommand,
  buildRecoveryKeyPassphraseCliCommand,
  decodeBackupPolicy,
  decodeBackupRun,
  decodeBackupSnapshot,
  decodeBackupStatus,
  decodeBackupTarget,
  isTargetCompatibleWithPolicy,
  type BackupPolicy,
  type BackupSnapshot,
  type BackupTarget,
} from "./model";


const sampleTarget: BackupTarget = {
  id: "tgt-s3-1",
  name: "offsite-s3",
  kind: "s3",
  config: { endpoint: "https://s3.example.com", bucket: "air-backups", region: "us-east-1", prefix: "prod/", addressing: "virtual" },
  secret_set: true,
  target_key_set: true,
  transfer_mode: "hub_relay",
  network_scope: "public",
  conditional_create: "required",
  retention_lock: { mode: "s3_object_lock", lock_mode: "governance", days: 30 },
  enabled: true,
  probe_state: "passed",
  probe_detail: "ok",
  created_by: "admin",
  created_at: 1_766_000_000,
  updated_at: 1_766_000_000,
};

const samplePolicy: BackupPolicy = {
  id: "pol-hub-1",
  name: "hub-daily",
  source_kind: "hub_control",
  source_spec: {},
  target_id: "tgt-s3-1",
  schedule_expr: "0 3 * * *",
  timezone: "UTC",
  misfire_policy: "skip",
  retention: { keep_last: 7, hourly: 0, daily: 7, weekly: 4, monthly: 6, yearly: 0, max_age_days: 0, min_keep: 1 },
  restore_drill_days: 30,
  failure_alert_threshold: 2,
  enabled: true,
  consecutive_failures: 0,
  chain_head_sha256: "a".repeat(64),
  created_by: "admin",
  created_at: 1_766_000_000,
  updated_at: 1_766_000_000,
};

const sampleSnapshot: BackupSnapshot = {
  id: "snap-acbk-001",
  policy_id: "pol-hub-1",
  target_id: "tgt-s3-1",
  run_id: "run-1",
  object_key: "prod/acbk/snap-acbk-001.acbk",
  manifest_key: "prod/acbk/snap-acbk-001.manifest.json",
  manifest_sha256: "a".repeat(64),
  prev_manifest_sha256: "",
  ciphertext_sha256: "b".repeat(64),
  ciphertext_bytes: 12_582_912,
  envelope_kind: "recovery_x25519",
  recovery_key_fp: "a1b2c3d4e5f60708",
  verify_state: "verified_integrity",
  verified_at: 1_766_000_100,
  pinned: false,
  created_at: 1_766_000_000,
};

describe("backups model strict decoders", () => {
  it("throws on unknown enum values instead of silently falling back", () => {
    expect(() =>
      decodeBackupStatus({
        activation: "broken",
        enabled_policies: 0,
        total_policies: 0,
        total_targets: 0,
        total_snapshots: 0,
        verified_snapshots: 0,
        inflight_runs: 0,
        recovery_key_active: false,
        installation_id: "i",
      }),
    ).toThrow(/unknown backup.status.activation/);

    expect(() =>
      decodeBackupTarget({
        id: "t",
        name: "t",
        kind: "gcs",
        config: {},
        secret_set: false,
        target_key_set: false,
        transfer_mode: "hub_relay",
        network_scope: "public",
        conditional_create: "required",
        retention_lock: { mode: "none" },
        enabled: false,
        probe_state: "unprobed",
        probe_detail: "",
        created_by: "a",
        created_at: 1,
        updated_at: 1,
      }),
    ).toThrow(/unknown target.kind/);

    expect(() =>
      decodeBackupSnapshot({ ...sampleSnapshot, verify_state: "maybe_ok" }),
    ).toThrow(/unknown snapshot.verify_state/);
  });

  it("normalizes JSON null optional fields from backend to undefined", () => {
    const st = decodeBackupStatus({
      activation: "dormant",
      enabled_policies: 0,
      total_policies: 0,
      total_targets: 0,
      total_snapshots: 0,
      verified_snapshots: 0,
      inflight_runs: 0,
      recovery_key_active: false,
      recovery_key_fp: null as unknown as undefined,
      installation_id: "inst-1",
    });
    expect(st.recovery_key_fp).toBeUndefined();

    const tgt = decodeBackupTarget({
      id: "t-null",
      name: "t-null",
      kind: "filesystem",
      node_id: null as unknown as undefined,
      config: { path: "/var/backups", prefix: "" },
      secret_set: false,
      target_key_set: false,
      transfer_mode: "hub_relay",
      network_scope: "private_allowed",
      conditional_create: "required",
      retention_lock: { mode: "none" },
      enabled: false,
      probe_state: "unprobed",
      probe_detail: null as unknown as string,
      probed_at: null as unknown as undefined,
      created_by: "admin",
      created_at: 1,
      updated_at: 1,
    });
    expect(tgt.node_id).toBeUndefined();
    expect(tgt.probed_at).toBeUndefined();
    expect(tgt.probe_detail).toBe("");

    const pol = decodeBackupPolicy({
      ...samplePolicy,
      node_id: null as unknown as undefined,
      verify_schedule_expr: null as unknown as undefined,
      next_run_at: null as unknown as undefined,
      next_verify_at: null as unknown as undefined,
      last_run_at: null as unknown as undefined,
      chain_head_sha256: null as unknown as string,
    });
    expect(pol.node_id).toBeUndefined();
    expect(pol.verify_schedule_expr).toBeUndefined();
    expect(pol.next_run_at).toBeUndefined();
    expect(pol.next_verify_at).toBeUndefined();
    expect(pol.last_run_at).toBeUndefined();
    expect(pol.chain_head_sha256).toBe("");

    const run = decodeBackupRun({
      id: "r-1",
      policy_id: null as unknown as undefined,
      policy_name: "p",
      node_id: null as unknown as undefined,
      trigger_kind: "manual",
      scheduled_for: null as unknown as undefined,
      state: "succeeded",
      cancel_requested: false,
      started_at: null as unknown as undefined,
      finished_at: null as unknown as undefined,
      bytes_written: 0,
      error_code: null as unknown as string,
      error_detail: null as unknown as string,
      created_at: 1,
    });
    expect(run.policy_id).toBeUndefined();
    expect(run.node_id).toBeUndefined();
    expect(run.scheduled_for).toBeUndefined();
    expect(run.started_at).toBeUndefined();
    expect(run.finished_at).toBeUndefined();
    expect(run.error_code).toBe("");
    expect(run.error_detail).toBe("");

    const snap = decodeBackupSnapshot({
      ...sampleSnapshot,
      prev_manifest_sha256: null as unknown as string,
      recovery_key_fp: null as unknown as undefined,
      verified_at: null as unknown as undefined,
      deleted_at: null as unknown as undefined,
      tombstone_key: null as unknown as undefined,
    });
    expect(snap.prev_manifest_sha256).toBe("");
    expect(snap.recovery_key_fp).toBeUndefined();
    expect(snap.verified_at).toBeUndefined();
    expect(snap.deleted_at).toBeUndefined();
    expect(snap.tombstone_key).toBeUndefined();
  });

  it("fails closed on missing or malformed config, retention, retention_lock, and source_spec fields", () => {
    // S3 missing required endpoint
    expect(() =>
      decodeBackupTarget({
        ...sampleTarget,
        config: { bucket: "b", region: "us-east-1", prefix: "", addressing: "virtual" },
      }),
    ).toThrow(/expected string for s3.endpoint/);

    // SFTP missing port (must NOT silently default to 22) and out-of-range port
    expect(() =>
      decodeBackupTarget({
        ...sampleTarget,
        kind: "sftp",
        config: { host: "h", username: "u", path: "/p", prefix: "", host_key_pins: [], auth: "private_key" },
      }),
    ).toThrow(/expected integer for sftp.port/);

    expect(() =>
      decodeBackupTarget({
        ...sampleTarget,
        kind: "sftp",
        config: { host: "h", port: 70000, username: "u", path: "/p", prefix: "", host_key_pins: [], auth: "private_key" },
      }),
    ).toThrow(/sftp.port must be <= 65535/);

    // SFTP non-string item in host_key_pins must be rejected instead of silently filtered
    expect(() =>
      decodeBackupTarget({
        ...sampleTarget,
        kind: "sftp",
        config: { host: "h", port: 22, username: "u", path: "/p", prefix: "", host_key_pins: ["SHA256:ok", 123], auth: "private_key" },
      }),
    ).toThrow("expected string for sftp.host_key_pins[1]");

    // retention_lock s3_object_lock missing / invalid days
    expect(() =>
      decodeBackupTarget({
        ...sampleTarget,
        retention_lock: { mode: "s3_object_lock", lock_mode: "governance", days: 0 },
      }),
    ).toThrow(/retention_lock.days must be >= 1/);

    // Policy retention missing keep_last (must NOT silently default to 1)
    expect(() =>
      decodeBackupPolicy({
        ...samplePolicy,
        retention: { hourly: 0, daily: 7, weekly: 0, monthly: 0, yearly: 0, max_age_days: 0, min_keep: 1 },
      }),
    ).toThrow(/expected integer for policy.retention.keep_last/);

    // Policy source_spec malformed mounts element
    expect(() =>
      decodeBackupPolicy({
        ...samplePolicy,
        source_spec: { mounts: ["/data", 42] },
      }),
    ).toThrow("expected string for policy.source_spec.mounts[1]");
  });

  it("coalesces SFTP host_key_pins: null (Go nil slice) to [] while rejecting undefined", () => {
    const decoded = decodeBackupTarget({
      ...sampleTarget,
      kind: "sftp",
      config: {
        host: "sftp.example.com",
        port: 2222,
        username: "backup",
        path: "/srv/backups",
        prefix: "prod/",
        host_key_pins: null,
        auth: "private_key",
      },
    });
    expect(decoded.kind).toBe("sftp");
    if (decoded.kind === "sftp") {
      expect(decoded.config.host_key_pins).toEqual([]);
      expect(decoded.config.port).toBe(2222);
    }

    expect(() =>
      decodeBackupTarget({
        ...sampleTarget,
        kind: "sftp",
        config: {
          host: "sftp.example.com",
          port: 2222,
          username: "backup",
          path: "/srv/backups",
          prefix: "prod/",
          auth: "private_key",
        },
      }),
    ).toThrow("expected string[] for sftp.host_key_pins");
  });

  it("normalizes backend-permitted omitted prefix and optional retention counters to Go zero values", () => {
    const fs = decodeBackupTarget({
      ...sampleTarget,
      kind: "filesystem",
      config: { path: "/var/backups" },
    });
    expect(fs.kind).toBe("filesystem");
    if (fs.kind === "filesystem") expect(fs.config.prefix).toBe("");

    const s3 = decodeBackupTarget({
      ...sampleTarget,
      config: { endpoint: "https://s3.example.com", bucket: "b", region: "us-east-1", addressing: "path" },
    });
    if (s3.kind === "s3") expect(s3.config.prefix).toBe("");
    else throw new Error("expected s3 target");

    const sftp = decodeBackupTarget({
      ...sampleTarget,
      kind: "sftp",
      config: { host: "h", port: 22, username: "u", path: "/p", host_key_pins: null, auth: "password" },
    });
    if (sftp.kind === "sftp") {
      expect(sftp.config.prefix).toBe("");
      expect(sftp.config.host_key_pins).toEqual([]);
    } else throw new Error("expected sftp target");

    const pol = decodeBackupPolicy({
      ...samplePolicy,
      retention: { keep_last: 7, min_keep: 1 },
    });
    expect(pol.retention).toEqual({
      keep_last: 7,
      hourly: 0,
      daily: 0,
      weekly: 0,
      monthly: 0,
      yearly: 0,
      max_age_days: 0,
      min_keep: 1,
    });
  });

  it("still fails closed on wrong types, null, or out-of-range values for optional prefix and retention counters", () => {
    expect(() =>
      decodeBackupTarget({ ...sampleTarget, kind: "filesystem", config: { path: "/var/backups", prefix: 123 } }),
    ).toThrow(/expected string for filesystem\.prefix/);
    expect(() =>
      decodeBackupTarget({
        ...sampleTarget,
        config: { endpoint: "https://s3.example.com", bucket: "b", region: "us-east-1", prefix: null, addressing: "path" },
      }),
    ).toThrow(/expected string for s3\.prefix/);
    expect(() =>
      decodeBackupTarget({
        ...sampleTarget,
        kind: "sftp",
        config: { host: "h", port: 22, username: "u", path: "/p", prefix: ["x"], host_key_pins: [], auth: "password" },
      }),
    ).toThrow(/expected string for sftp\.prefix/);

    expect(() =>
      decodeBackupPolicy({ ...samplePolicy, retention: { keep_last: 7, min_keep: 1, daily: -1 } }),
    ).toThrow(/policy\.retention\.daily must be >= 0/);
    expect(() =>
      decodeBackupPolicy({ ...samplePolicy, retention: { keep_last: 7, min_keep: 1, daily: "3" } }),
    ).toThrow(/expected integer for policy\.retention\.daily/);
    expect(() =>
      decodeBackupPolicy({ ...samplePolicy, retention: { keep_last: 7, min_keep: 1, hourly: 1.5 } }),
    ).toThrow(/expected integer for policy\.retention\.hourly/);
    expect(() =>
      decodeBackupPolicy({ ...samplePolicy, retention: { keep_last: 7, min_keep: 1, weekly: null } }),
    ).toThrow(/expected integer for policy\.retention\.weekly/);
    // 必填项省略仍然拒绝
    expect(() =>
      decodeBackupPolicy({ ...samplePolicy, retention: { keep_last: 7 } }),
    ).toThrow(/expected integer for policy\.retention\.min_keep/);
  });

  it("enforces ValidatePolicyTargetOwnership compatibility for filesystem vs s3/sftp targets", () => {
    const s3Direct: BackupTarget = { ...sampleTarget, id: "tgt-s3-d", transfer_mode: "direct", node_id: undefined };
    const sftpDirect: BackupTarget = {
      ...sampleTarget,
      id: "tgt-sftp-d",
      kind: "sftp",
      config: { host: "bk.example.com", port: 22, username: "bk", path: "/backups", prefix: "", host_key_pins: ["SHA256:abc"], auth: "private_key" },
      transfer_mode: "direct",
      node_id: undefined,
    };
    const fsDirect: BackupTarget = {
      ...sampleTarget,
      id: "tgt-fs-d",
      kind: "filesystem",
      config: { path: "/mnt/bk", prefix: "" },
      transfer_mode: "direct",
      node_id: "node-a",
    };
    const fsRelay: BackupTarget = {
      ...sampleTarget,
      id: "tgt-fs-r",
      kind: "filesystem",
      config: { path: "/var/backups", prefix: "" },
      transfer_mode: "hub_relay",
      node_id: undefined,
    };
    // S3 & SFTP direct targets have no node_id and are allowed for both hub_control and Spoke/Hub-local policies
    expect(isTargetCompatibleWithPolicy(s3Direct, "hub_control", undefined)).toBe(true);
    expect(isTargetCompatibleWithPolicy(s3Direct, "host_paths", "node-a")).toBe(true);
    expect(isTargetCompatibleWithPolicy(s3Direct, "service_docker", undefined)).toBe(true);
    expect(isTargetCompatibleWithPolicy(sftpDirect, "hub_control", undefined)).toBe(true);
    expect(isTargetCompatibleWithPolicy(sftpDirect, "host_paths", "node-b")).toBe(true);
    // filesystem + direct requires matching non-empty policy node_id and forbids hub_control
    expect(isTargetCompatibleWithPolicy(fsDirect, "hub_control", undefined)).toBe(false);
    expect(isTargetCompatibleWithPolicy(fsDirect, "host_paths", undefined)).toBe(false);
    expect(isTargetCompatibleWithPolicy(fsDirect, "host_paths", "node-a")).toBe(true);
    expect(isTargetCompatibleWithPolicy(fsDirect, "host_paths", "node-b")).toBe(false);
    // filesystem + hub_relay allows any policy when target has no node_id
    expect(isTargetCompatibleWithPolicy(fsRelay, "hub_control", undefined)).toBe(true);
    expect(isTargetCompatibleWithPolicy(fsRelay, "host_paths", "node-a")).toBe(true);
  });

  it("builds offline CLI commands aligned with AirCLI-CTL flags", () => {
    expect(buildRecoveryKeyPassphraseCliCommand()).toBe(
      "airctl backup recovery-key convert --in ./aircreach-recovery.key --to protected --protect-passphrase-file ./passphrase.txt --out ./aircreach-recovery.airkp1.key",
    );
    expect(buildOfflineVerifyCommand("snap-1")).toBe(
      "airctl backup verify snap-1 --from file:///path/to/target --recovery-key-file ./aircreach-recovery.key",
    );
    expect(buildDrillReportCommand("snap-1")).toBe(
      "airctl backup snapshot drill report snap-1 --passed",
    );
  });
});
