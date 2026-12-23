import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createTestFactSource, verdict } from "../../access/testing";
import { renderRoute } from "../../testing/render-with-providers";
import {
  decodeBackupSnapshot,
  decodeBackupStatus,
  decodeBackupTarget,
  isTargetCompatibleWithPolicy,
  type BackupPolicy,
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

  it("enforces direct vs hub_relay node linkage compatibility", () => {
    const directTarget: BackupTarget = { ...sampleTarget, id: "tgt-d", transfer_mode: "direct", node_id: "node-a" };
    expect(isTargetCompatibleWithPolicy(sampleTarget, "hub_control", undefined)).toBe(true);
    expect(isTargetCompatibleWithPolicy(directTarget, "hub_control", undefined)).toBe(false);
    expect(isTargetCompatibleWithPolicy(directTarget, "host_paths", "node-a")).toBe(true);
    expect(isTargetCompatibleWithPolicy(directTarget, "host_paths", "node-b")).toBe(false);
    expect(isTargetCompatibleWithPolicy(sampleTarget, "host_paths", "node-a")).toBe(true);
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

  it("存储目标 Tab：支持探测能力展示与 direct 模式必填 node_id 校验", async () => {
    const backupsSource = createTestBackupsSource({ targets: [sampleTarget] });

    await renderRoute("/governance/backups?tab=targets", {
      backupsSource,
      accessSource: createTestFactSource({ ops: BACKUP_ADMIN_OPS }),
    });

    expect(await screen.findByText("offsite-s3")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /探测/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(backupsSource.calls).toContain("target.probe tgt-s3-1"));
    expect(await screen.findByText(/最近探测能力实测/)).toBeTruthy();

    // 新建目标时校验 direct 模式必填 node_id
    await userEvent.click(screen.getByRole("button", { name: /新建存储目标/ }));
    const dialog = await screen.findByRole("dialog", { name: /新建存储目标/ });
    await userEvent.type(within(dialog).getByLabelText("目标名称"), "edge-direct");
    await userEvent.click(within(dialog).getByRole("radio", { name: /节点直连/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "保存" }));
    expect(await within(dialog).findByText(/直连模式（direct）必须填写归属节点 ID/)).toBeTruthy();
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
    expect(dialog.textContent).toContain("airctl backup verify snap-acbk-001");
    expect(dialog.textContent).toContain("airctl backup restore-hub");
    // 浏览器中绝不出现私钥输入框
    expect(within(dialog).queryByLabelText(/私钥/)).toBeNull();
  });
});
