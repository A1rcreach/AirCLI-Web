import { afterEach, describe, expect, it, vi } from "vitest";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSyncRestoreSource } from "./testing";
import { createTestFleetSource, SAMPLE_HUB } from "../fleet/testing";
import { ControlError } from "../../control";
import { isJobTerminal, jobPollInterval } from "./model";
import type { RestoreJob, SyncJob } from "./source";

const access = () =>
  createTestFactSource({
    ops: Object.fromEntries(
      [
        "node.list",
        "node.hub.status",
        "node.sync.list",
        "node.sync.show",
        "node.restore.list",
        "node.restore.show",
      ].map((op) => [op, verdict(true)]),
    ),
  });

const syncJob = (phase: string): SyncJob => ({
  id: "sync-1",
  sourceNodeId: "n1",
  targets: ["n2"],
  objects: [{ kind: "service", name: "web" }],
  conflict: "reject",
  phase,
  error: "",
  createdBy: "admin",
  createdAt: 1,
  updatedAt: 2,
  payloadSha256: "aa",
  targetResults: [{ nodeId: "n2", phase: "applied", error: "", updatedAt: 2 }],
});

const restoreJob = (phase: string): RestoreJob => ({
  id: "rst-1",
  sourceNodeId: "n1",
  targetNodeId: "n2",
  serviceName: "web",
  archive: "a.tar",
  contentSha256: "bb",
  remaps: [],
  phase,
  error: "",
  createdBy: "admin",
  createdAt: 1,
  updatedAt: 2,
  targetResults: [],
});

afterEach(() => {
  vi.useRealTimers();
});

const JOB = 3000;

describe("任务详情轮询", () => {
  it("终态枚举：succeeded / failed / cancelled 为终态，prepared 等仍在推进", () => {
    expect(["succeeded", "failed", "cancelled"].map(isJobTerminal)).toEqual([
      true,
      true,
      true,
    ]);
    expect(
      ["pending", "preparing", "prepared", "committing"].map(isJobTerminal),
    ).toEqual([false, false, false, false]);
    expect(jobPollInterval({ state: {} })).toBe(3000);
    expect(jobPollInterval({ state: { data: { phase: "committing" } } })).toBe(
      3000,
    );
    expect(jobPollInterval({ state: { data: { phase: "failed" } } })).toBe(
      false,
    );
  });

  it("同步任务：进行中每 3 秒重读，进入终态后不再定时重读", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const running = createTestSyncRestoreSource({
      syncs: [syncJob("committing")],
    });
    let runningCalls = 0;
    const runningShowSync = running.showSync;
    running.showSync = async (id, signal) => {
      runningCalls += 1;
      return runningShowSync(id, signal);
    };
    const first = await renderRoute("/hosts/local/sync/sync-1", {
      fleetSource: createTestFleetSource({ hub: SAMPLE_HUB }),
      syncRestoreSource: running,
      accessSource: access(),
    });
    await vi.waitFor(() => expect(runningCalls).toBe(1));
    await vi.advanceTimersByTimeAsync(9500);
    expect(runningCalls).toBeGreaterThanOrEqual(3);
    first.unmount();

    const done = createTestSyncRestoreSource({
      syncs: [syncJob("succeeded")],
    });
    let doneCalls = 0;
    const doneShowSync = done.showSync;
    done.showSync = async (id, signal) => {
      doneCalls += 1;
      return doneShowSync(id, signal);
    };
    await renderRoute("/hosts/local/sync/sync-1", {
      fleetSource: createTestFleetSource({ hub: SAMPLE_HUB }),
      syncRestoreSource: done,
      accessSource: access(),
    });
    await vi.waitFor(() => expect(doneCalls).toBe(1));
    await vi.advanceTimersByTimeAsync(12000);
    expect(doneCalls).toBe(1);
  });

  it("恢复任务：终态 failed 后不再定时重读，prepared 等待确认时继续轮询", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const failed = createTestSyncRestoreSource({
      restores: [restoreJob("failed")],
    });
    let failedCalls = 0;
    const failedShowRestore = failed.showRestore;
    failed.showRestore = async (id, signal) => {
      failedCalls += 1;
      return failedShowRestore(id, signal);
    };
    const first = await renderRoute("/hosts/local/restore/rst-1", {
      fleetSource: createTestFleetSource({ hub: SAMPLE_HUB }),
      syncRestoreSource: failed,
      accessSource: access(),
    });
    await vi.waitFor(() => expect(failedCalls).toBe(1));
    await vi.advanceTimersByTimeAsync(12000);
    expect(failedCalls).toBe(1);
    first.unmount();

    const prepared = createTestSyncRestoreSource({
      restores: [restoreJob("prepared")],
    });
    let preparedCalls = 0;
    const preparedShowRestore = prepared.showRestore;
    prepared.showRestore = async (id, signal) => {
      preparedCalls += 1;
      return preparedShowRestore(id, signal);
    };
    await renderRoute("/hosts/local/restore/rst-1", {
      fleetSource: createTestFleetSource({ hub: SAMPLE_HUB }),
      syncRestoreSource: prepared,
      accessSource: access(),
    });
    await vi.waitFor(() => expect(preparedCalls).toBe(1));
    await vi.advanceTimersByTimeAsync(9500);
    expect(preparedCalls).toBeGreaterThanOrEqual(3);
  });
});

describe("任务详情轮询：读取失败时的停止条件", () => {
  const err = (status: number) => new ControlError(status, "probe", null, null, null);

  it.each([401, 403, 404, 501])("尚未取到数据且 HTTP %i 这类不可重试错误：停止 3 秒轮询", (status) => {
    expect(jobPollInterval({ state: { status: "error", error: err(status) } })).toBe(false);
  });

  it.each([408, 429, 500, 503])("HTTP %i 这类短暂失败：继续每 3 秒轮询", (status) => {
    expect(jobPollInterval({ state: { status: "error", error: err(status) } })).toBe(JOB);
  });

  it("已有数据后刷新遇到 404 也停止；遇到 500 时按数据是否终态决定", () => {
    expect(jobPollInterval({ state: { status: "error", error: err(404), data: { phase: "committing" } } })).toBe(false);
    expect(jobPollInterval({ state: { status: "error", error: err(500), data: { phase: "committing" } } })).toBe(JOB);
    expect(jobPollInterval({ state: { status: "success", data: { phase: "succeeded" } } })).toBe(false);
  });

  it("非 HTTP 错误（网络异常）继续轮询", () => {
    expect(jobPollInterval({ state: { status: "error", error: new Error("offline") } })).toBe(JOB);
  });
});
