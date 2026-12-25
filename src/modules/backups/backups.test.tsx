import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createTestFactSource, verdict } from "../../access/testing";
import { renderRoute, renderWithProviders } from "../../testing/render-with-providers";
import { RecoveryKeyDialog } from "./RecoveryKeyDialog";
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
  type BackupRecoveryKeyInit,
  type BackupSnapshot,
  type BackupTarget,
} from "./model";
import { createTestBackupsSource } from "./testing";

const BACKUP_ADMIN_OPS = Object.fromEntries(
  [
    ["backup.status", "read", "none"],
    ["backup.target.list", "read", "none"],
    ["backup.target.show", "read", "none"],
    ["backup.target.create", "write", "standard"],
    ["backup.target.update", "write", "standard"],
    ["backup.target.delete", "write", "critical"],
    ["backup.target.probe", "write", "standard"],
    ["backup.policy.list", "read", "none"],
    ["backup.policy.show", "read", "none"],
    ["backup.policy.preview", "read", "none"],
    ["backup.policy.create", "write", "standard"],
    ["backup.policy.update", "write", "standard"],
    ["backup.policy.enable", "write", "standard"],
    ["backup.policy.disable", "write", "standard"],
    ["backup.policy.delete", "write", "critical"],
    ["backup.run.list", "read", "none"],
    ["backup.run.show", "read", "none"],
    ["backup.run.start", "write", "standard"],
    ["backup.run.cancel", "write", "standard"],
    ["backup.snapshot.list", "read", "none"],
    ["backup.snapshot.show", "read", "none"],
    ["backup.snapshot.verify", "write", "standard"],
    ["backup.snapshot.pin", "write", "standard"],
    ["backup.snapshot.unpin", "write", "standard"],
    ["backup.snapshot.delete", "write", "critical"],
    ["backup.snapshot.drill.report", "write", "standard"],
    ["backup.recovery_key.status", "read", "none"],
    ["backup.recovery_key.init", "write", "standard"],
    ["backup.recovery_key.confirm", "write", "standard"],
    ["backup.recovery_key.rotate", "write", "critical"],
  ].map(([op, effect, confirm]) => [
    op,
    verdict(true, effect as "read" | "write", confirm as "none" | "standard" | "critical"),
  ]),
);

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

describe("/governance/backups 页面", () => {
  it("默认 Dormant 态渲染冷静中性空状态并可启动 Recovery Key 初始化仪式", async () => {
    const backupsSource = createTestBackupsSource();
    await renderRoute("/governance/backups", {
      backupsSource,
      accessSource: createTestFactSource({ ops: BACKUP_ADMIN_OPS }),
    });

    expect(await screen.findByText("声明式备份默认未开启")).toBeTruthy();
    expect(screen.getByText(/零后台调度循环/)).toBeTruthy();

    // 启动 Recovery Key 初始化仪式
    const initButtons = screen.getAllByRole("button", { name: /初始化恢复密钥/ });
    const firstInit = initButtons[0];
    if (!firstInit) throw new Error('expected init button');
    await userEvent.click(firstInit);

    const dialog = await screen.findByRole("dialog", { name: /初始化离线恢复密钥/ });
    expect(dialog.textContent).toContain("Hub 永不保存恢复私钥");
    await userEvent.click(within(dialog).getByRole("button", { name: /生成一次性密钥载体/ }));

    const carrierEl = await within(dialog).findByTestId("recovery-key-carrier");
    expect(carrierEl.textContent).toMatch(/^airk1/);

    // 确认码错误时阻断提交
    const codeInput = within(dialog).getByLabelText(/输入确认码/);
    await userEvent.type(codeInput, "00000000");
    await userEvent.click(within(dialog).getByRole("button", { name: /确认已离线保存并启用公钥/ }));
    expect(await within(dialog).findByText(/确认码与本次生成的指纹后 8 位不匹配/)).toBeTruthy();

    // 填入正确确认码并提交
    await userEvent.clear(codeInput);
    await userEvent.type(codeInput, "e5f60708");
    await userEvent.click(within(dialog).getByRole("button", { name: /确认已离线保存并启用公钥/ }));

    await waitFor(() => expect(backupsSource.calls).toContain("recovery_key.confirm pend-rk-1 e5f60708"));
  });

  it("Active 态渲染 4 列 KPI 并支持一键触发 Hub 自备份", async () => {
    const backupsSource = createTestBackupsSource({
      targets: [sampleTarget],
      policies: [samplePolicy],
      snapshots: [sampleSnapshot],
      recoveryKey: {
        active: { id: "rk-1", fingerprint: "a1b2c3d4e5f60708", active: true, snapshot_count: 1, created_by: "admin", created_at: 1_766_000_000 },
        keys: [],
      },
    });

    await renderRoute("/governance/backups", {
      backupsSource,
      accessSource: createTestFactSource({ ops: BACKUP_ADMIN_OPS }),
    });

    expect(await screen.findByText("启用策略")).toBeTruthy();
    expect(screen.getByText("已校验快照")).toBeTruthy();
    expect(screen.getByText("hub-daily")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: /立即备份 Hub/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(backupsSource.calls).toContain("run.start pol-hub-1"));
  });

  it("策略 Tab：展示调度语义预览、支持预览弹窗与新建策略实时 Cron 校验", async () => {
    const backupsSource = createTestBackupsSource({
      targets: [sampleTarget],
      policies: [samplePolicy],
    });

    await renderRoute("/governance/backups?tab=policies", {
      backupsSource,
      accessSource: createTestFactSource({ ops: BACKUP_ADMIN_OPS }),
    });

    expect(await screen.findByText("每天 03:00 执行")).toBeTruthy();

    // 打开新建策略弹窗并验证 Cron 实时预览
    await userEvent.click(screen.getByRole("button", { name: /新建策略/ }));
    const dialog = await screen.findByRole("dialog", { name: /新建策略/ });
    expect(dialog.textContent).toContain("未来 5 次触发预览");

    await userEvent.type(within(dialog).getByLabelText("策略名称"), "hub-weekly");
    await userEvent.click(within(dialog).getByRole("button", { name: "保存" }));

    await waitFor(() => expect(backupsSource.calls).toContain("policy.create hub-weekly"));
  });

  it("存储目标 Tab：S3 direct 不展示且不发 node_id，filesystem direct 必填 node_id 且编辑禁用 transfer_mode，切 kind 清密钥与锁，探测失败报错", async () => {
    const fsDirectTarget: BackupTarget = {
      ...sampleTarget,
      id: "tgt-fs-direct",
      name: "edge-fs",
      kind: "filesystem",
      node_id: "node-a",
      config: { path: "/mnt/backups", prefix: "" },
      transfer_mode: "direct",
      retention_lock: { mode: "none" },
    };
    const baseSource = createTestBackupsSource({ targets: [sampleTarget, fsDirectTarget] });
    const createdPayloads: Array<Parameters<typeof baseSource.createTarget>[0]> = [];
    let failProbe = false;
    const backupsSource = {
      ...baseSource,
      async createTarget(params: Parameters<typeof baseSource.createTarget>[0]) {
        createdPayloads.push(params);
        return baseSource.createTarget(params);
      },
      async probeTarget(id: string) {
        if (failProbe) throw new Error("probe connection refused");
        return baseSource.probeTarget(id);
      },
    };

    await renderRoute("/governance/backups?tab=targets", {
      backupsSource,
      accessSource: createTestFactSource({ ops: BACKUP_ADMIN_OPS }),
    });

    expect(await screen.findByText("offsite-s3")).toBeTruthy();
    const firstProbeBtn = screen.getAllByRole("button", { name: /探测/ })[0];
    if (!firstProbeBtn) throw new Error("expected probe button");
    await userEvent.click(firstProbeBtn);
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(backupsSource.calls).toContain("target.probe tgt-s3-1"));
    expect(await screen.findByText(/最近探测能力实测/)).toBeTruthy();

    // 探测失败应展示 UI 错误
    failProbe = true;
    const retryProbeBtn = screen.getAllByRole("button", { name: /探测/ })[0];
    if (!retryProbeBtn) throw new Error("expected retry probe button");
    await userEvent.click(retryProbeBtn);
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    expect(await screen.findByText(/probe connection refused/)).toBeTruthy();

    // 新建 S3 direct 目标：不显示 node_id，提交不带 node_id
    await userEvent.click(screen.getByRole("button", { name: /新建存储目标/ }));
    const dialog = await screen.findByRole("dialog", { name: /新建存储目标/ });
    await userEvent.type(within(dialog).getByLabelText("目标名称"), "s3-direct-1");
    await userEvent.click(within(dialog).getByRole("radio", { name: /节点直连/ }));
    expect(within(dialog).queryByLabelText(/归属节点 ID/)).toBeNull();
    await userEvent.type(within(dialog).getByLabelText(/Endpoint/), "https://s3.example.com");
    await userEvent.type(within(dialog).getByLabelText(/Bucket/), "bk-bucket");
    await userEvent.type(within(dialog).getByLabelText(/Access Key ID/), "AKIA123");
    await userEvent.type(within(dialog).getByLabelText(/Secret Access Key/), "SECRET456");

    // 切 kind 到 filesystem：重置 retention_lock_mode、清空已输入的 S3 密钥、显示 node_id 且必填
    await userEvent.click(within(dialog).getByRole("combobox", { name: "不可变保留锁" }));
    await userEvent.click(await screen.findByRole("option", { name: /服务商托管不可变/ }));
    await userEvent.click(within(dialog).getByRole("combobox", { name: "存储类型" }));
    await userEvent.click(await screen.findByRole("option", { name: /显式文件系统目录/ }));
    const lockTrigger = within(dialog).getByRole("combobox", { name: "不可变保留锁" });
    expect(lockTrigger.textContent).toContain("无保留锁");
    await userEvent.click(lockTrigger);
    const lockOptions = await screen.findAllByRole("option");
    expect(lockOptions).toHaveLength(1);
    const onlyLockOpt = lockOptions[0];
    if (!onlyLockOpt) throw new Error("expected none lock option");
    await userEvent.click(onlyLockOpt);
    expect(within(dialog).getByLabelText(/归属节点 ID/)).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "保存" }));
    expect(await within(dialog).findByText(/直连模式（direct）必须填写归属节点 ID/)).toBeTruthy();

    // 切回 s3：旧输入的密钥已清空
    await userEvent.click(within(dialog).getByRole("combobox", { name: "存储类型" }));
    await userEvent.click(await screen.findByRole("option", { name: /S3 对象存储/ }));
    expect((within(dialog).getByLabelText(/Access Key ID/) as HTMLInputElement).value).toBe("");
    await userEvent.type(within(dialog).getByLabelText(/Access Key ID/), "AKIA789");
    await userEvent.type(within(dialog).getByLabelText(/Secret Access Key/), "SECRET000");
    await userEvent.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() => expect(createdPayloads).toHaveLength(1));
    expect(createdPayloads[0]?.kind).toBe("s3");
    expect(createdPayloads[0]?.transfer_mode).toBe("direct");
    expect(createdPayloads[0]?.node_id).toBeUndefined();

    // 编辑 filesystem + direct 目标：禁用 transfer_mode 切换
    const edgeRow = (await screen.findByText("edge-fs")).closest("tr");
    if (!edgeRow) throw new Error("expected edge-fs table row");
    await userEvent.click(within(edgeRow).getByRole("button", { name: /编辑/ }));
    const editDialog = await screen.findByRole("dialog", { name: /编辑存储目标/ });
    const relayRadio = within(editDialog).getByRole("radio", { name: /Hub 中转/ }) as HTMLButtonElement;
    expect(relayRadio.disabled).toBe(true);
  });

  it("策略 Tab：S3 direct 对 hub_control 与 Spoke 均可选，非 hub_control 策略允许省略 node_id 代表 Hub 本机", async () => {
    const s3Direct: BackupTarget = { ...sampleTarget, id: "tgt-s3-direct", name: "s3-direct", transfer_mode: "direct", node_id: undefined };
    const baseSource = createTestBackupsSource({ targets: [s3Direct] });
    const createdPolicies: Array<Parameters<typeof baseSource.createPolicy>[0]> = [];
    const backupsSource = {
      ...baseSource,
      async createPolicy(params: Parameters<typeof baseSource.createPolicy>[0]) {
        createdPolicies.push(params);
        return baseSource.createPolicy(params);
      },
    };

    await renderRoute("/governance/backups?tab=policies", {
      backupsSource,
      accessSource: createTestFactSource({ ops: BACKUP_ADMIN_OPS }),
    });

    await userEvent.click(await screen.findByRole("button", { name: /新建策略/ }));
    const dialog = await screen.findByRole("dialog", { name: /新建策略/ });
    // 默认 hub_control 下 s3-direct 可选
    await userEvent.click(within(dialog).getByRole("combobox", { name: "存储目标" }));
    expect(await screen.findByRole("option", { name: /s3-direct/ })).toBeTruthy();
    await userEvent.click(await screen.findByRole("option", { name: /s3-direct/ }));

    // 切换到 service_docker 且留空 node_id（Hub 本机）仍可保存，node_id 为 undefined
    await userEvent.type(within(dialog).getByLabelText("策略名称"), "hub-local-docker");
    await userEvent.click(within(dialog).getByRole("combobox", { name: "来源类型" }));
    await userEvent.click(await screen.findByRole("option", { name: /Docker 服务/ }));
    await userEvent.type(within(dialog).getByLabelText("服务名称"), "grafana");
    await userEvent.click(within(dialog).getByRole("combobox", { name: "存储目标" }));
    await userEvent.click(await screen.findByRole("option", { name: /s3-direct/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "保存" }));

    await waitFor(() => expect(createdPolicies).toHaveLength(1));
    expect(createdPolicies[0]?.source_kind).toBe("service_docker");
    expect(createdPolicies[0]?.node_id).toBeUndefined();
    expect(createdPolicies[0]?.target_id).toBe("tgt-s3-direct");
  });

  it("Recovery Key 弹窗：展示真实 recovery-key convert 口令封装命令，且异步关窗后不回写一次性 carrier", async () => {
    let resolveInit!: (v: BackupRecoveryKeyInit) => void;
    const baseSource = createTestBackupsSource();
    const backupsSource = {
      ...baseSource,
      initRecoveryKey: () => new Promise<BackupRecoveryKeyInit>((res) => { resolveInit = res; }),
    };

    await renderRoute("/governance/backups", {
      backupsSource,
      accessSource: createTestFactSource({ ops: BACKUP_ADMIN_OPS }),
    });

    const firstInitBtn = (await screen.findAllByRole("button", { name: /初始化恢复密钥/ }))[0];
    if (!firstInitBtn) throw new Error("expected init button");
    await userEvent.click(firstInitBtn);
    const dialog = await screen.findByRole("dialog", { name: /初始化离线恢复密钥/ });
    expect(dialog.textContent).toContain("airctl backup recovery-key convert --in ./aircreach-recovery.key --to protected --protect-passphrase-file ./passphrase.txt --out ./aircreach-recovery.airkp1.key");
    expect(dialog.textContent).not.toContain("recovery-key init --format");

    // 触发异步生成，但在响应返回前关闭弹窗
    await userEvent.click(within(dialog).getByRole("button", { name: /生成一次性密钥载体/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "取消" }));

    // 后端延迟返回一次性私钥载体
    resolveInit({
      pending_id: "pend-late",
      fingerprint: "11223344aabbccdd",
      confirm_hint: "aabbccdd",
      carrier: "airk1secretleakedcarrier",
      previous_snapshots: 0,
    });

    // 重新打开弹窗，不应泄露或回写刚才的 carrier
    const reopenInitBtn = (await screen.findAllByRole("button", { name: /初始化恢复密钥/ }))[0];
    if (!reopenInitBtn) throw new Error("expected reopen init button");
    await userEvent.click(reopenInitBtn);
    const reopened = await screen.findByRole("dialog", { name: /初始化离线恢复密钥/ });
    expect(within(reopened).queryByTestId("recovery-key-carrier")).toBeNull();
    expect(reopened.textContent).not.toContain("airk1secretleakedcarrier");
  });

  it("Recovery Key 弹窗：父组件直接把受控 open 置 false 后重开，旧 carrier、确认码与错误提示彻底清除", async () => {
    function ControlledHarness() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button" data-testid="parent-close" onClick={() => setOpen(false)} />
          <button type="button" data-testid="parent-open" onClick={() => setOpen(true)} />
          <RecoveryKeyDialog open={open} mode="init" onOpenChange={setOpen} />
        </>
      );
    }
    await renderWithProviders(<ControlledHarness />, { backupsSource: createTestBackupsSource() });

    const dialog = await screen.findByRole("dialog", { name: /初始化离线恢复密钥/ });
    await userEvent.click(within(dialog).getByRole("button", { name: /生成一次性密钥载体/ }));
    const carrierEl = await within(dialog).findByTestId("recovery-key-carrier");
    expect(carrierEl.textContent).toMatch(/^airk1/);

    // 输入错误确认码并提交，制造错误提示与已填写的确认码
    const codeInput = within(dialog).getByLabelText(/输入确认码/);
    await userEvent.type(codeInput, "00000000");
    await userEvent.click(within(dialog).getByRole("button", { name: /确认已离线保存并启用公钥/ }));
    expect(await within(dialog).findByText(/确认码与本次生成的指纹后 8 位不匹配/)).toBeTruthy();

    // 不经关闭按钮，由父组件直接关闭再重新打开
    fireEvent.click(screen.getByTestId("parent-close"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByTestId("recovery-key-carrier")).toBeNull();
    fireEvent.click(screen.getByTestId("parent-open"));

    const reopened = await screen.findByRole("dialog", { name: /初始化离线恢复密钥/ });
    expect(within(reopened).queryByTestId("recovery-key-carrier")).toBeNull();
    expect(reopened.textContent).not.toContain("airk1qqqq");
    expect(within(reopened).queryByText(/确认码与本次生成的指纹后 8 位不匹配/)).toBeNull();
    expect(within(reopened).queryByLabelText(/输入确认码/)).toBeNull();
    expect(within(reopened).getByRole("button", { name: /生成一次性密钥载体/ })).toBeTruthy();
  });

  it("快照与演练 Tab：展示清单链与校验状态、支持校验/固定及离线 CLI 演练命令（不收私钥）", async () => {
    const backupsSource = createTestBackupsSource({
      targets: [sampleTarget],
      policies: [samplePolicy],
      snapshots: [sampleSnapshot],
    });

    await renderRoute("/governance/backups?tab=snapshots", {
      backupsSource,
      accessSource: createTestFactSource({ ops: BACKUP_ADMIN_OPS }),
    });

    expect(await screen.findByText("完整性已验")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /校验完整性/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(backupsSource.calls).toContain("snapshot.verify snap-acbk-001"));

    await userEvent.click(screen.getByRole("button", { name: /离线演练 \/ 恢复/ }));
    const dialog = await screen.findByRole("dialog", { name: /离线恢复与沙箱演练指引/ });
    expect(dialog.textContent).toContain("airctl backup verify snap-acbk-001 --from file:///path/to/target --recovery-key-file ./aircreach-recovery.key");
    expect(dialog.textContent).toContain("airctl backup snapshot drill report snap-acbk-001 --passed");
    expect(dialog.textContent).toContain("airctl backup restore-hub");
    expect(dialog.textContent).toContain("不自动变更校验状态");
    // 浏览器中绝不出现私钥输入框
    expect(within(dialog).queryByLabelText(/私钥/)).toBeNull();
  });
});

describe("备份目标 enabled 显式传参契约", () => {
  it("创建与编辑备份目标时始终显式传递布尔 enabled（不省略）", async () => {
    const capturedCreate: Array<unknown> = [];
    const capturedUpdate: Array<unknown> = [];
    const base = createTestBackupsSource({ targets: [sampleTarget], policies: [samplePolicy], snapshots: [sampleSnapshot] });
    const origCreate = base.createTarget.bind(base);
    const origUpdate = base.updateTarget.bind(base);
    base.createTarget = async (params) => {
      capturedCreate.push(params.enabled);
      return origCreate(params);
    };
    base.updateTarget = async (params) => {
      capturedUpdate.push(params.enabled);
      return origUpdate(params);
    };
    await renderRoute("/governance/backups?tab=targets", {
      backupsSource: base,
      accessSource: createTestFactSource({ ops: BACKUP_ADMIN_OPS }),
    });
    expect(await screen.findByText("offsite-s3")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: /新建存储目标/ }));
    const dialog = await screen.findByRole("dialog", { name: /新建存储目标/ });
    await userEvent.type(within(dialog).getByLabelText("目标名称"), "s3-explicit");
    await userEvent.type(within(dialog).getByLabelText(/Endpoint/), "https://s3.example.com");
    await userEvent.type(within(dialog).getByLabelText(/Bucket/), "bk-bucket");
    await userEvent.type(within(dialog).getByLabelText(/Access Key ID/), "AKIA123");
    await userEvent.type(within(dialog).getByLabelText(/Secret Access Key/), "SECRET456");
    await userEvent.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() => expect(capturedCreate).toEqual([false]));

    const row = (await screen.findByText("offsite-s3")).closest("tr");
    if (!row) throw new Error("expected offsite-s3 row");
    await userEvent.click(within(row).getByRole("button", { name: /编辑/ }));
    const editDialog = await screen.findByRole("dialog", { name: /编辑存储目标/ });
    await userEvent.click(within(editDialog).getByRole("button", { name: "保存" }));
    await waitFor(() => expect(capturedUpdate).toEqual([true]));
  });
});
