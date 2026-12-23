import { afterEach, describe, expect, it, vi } from "vitest";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestNodesSource, SAMPLE_HUB } from "./testing";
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
    const running = createTestNodesSource({
      hub: SAMPLE_HUB,
      syncs: [syncJob("committing")],
    });
    let runningCalls = 0;
    const runningShowSync = running.showSync;
    running.showSync = async (id, signal) => {
      runningCalls += 1;
      return runningShowSync(id, signal);
    };
    const first = await renderRoute("/hosts/local/sync/sync-1", {
      nodesSource: running,
      accessSource: access(),
    });
    await vi.waitFor(() => expect(runningCalls).toBe(1));
    await vi.advanceTimersByTimeAsync(9500);
    expect(runningCalls).toBeGreaterThanOrEqual(3);
    first.unmount();

    const done = createTestNodesSource({
      hub: SAMPLE_HUB,
      syncs: [syncJob("succeeded")],
    });
    let doneCalls = 0;
    const doneShowSync = done.showSync;
    done.showSync = async (id, signal) => {
      doneCalls += 1;
      return doneShowSync(id, signal);
    };
    await renderRoute("/hosts/local/sync/sync-1", {
      nodesSource: done,
      accessSource: access(),
    });
    await vi.waitFor(() => expect(doneCalls).toBe(1));
    await vi.advanceTimersByTimeAsync(12000);
    expect(doneCalls).toBe(1);
  });

  it("恢复任务：终态 failed 后不再定时重读，prepared 等待确认时继续轮询", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const failed = createTestNodesSource({
      hub: SAMPLE_HUB,
      restores: [restoreJob("failed")],
    });
    let failedCalls = 0;
    const failedShowRestore = failed.showRestore;
    failed.showRestore = async (id, signal) => {
      failedCalls += 1;
      return failedShowRestore(id, signal);
    };
    const first = await renderRoute("/hosts/local/restore/rst-1", {
      nodesSource: failed,
      accessSource: access(),
    });
    await vi.waitFor(() => expect(failedCalls).toBe(1));
    await vi.advanceTimersByTimeAsync(12000);
    expect(failedCalls).toBe(1);
    first.unmount();

    const prepared = createTestNodesSource({
      hub: SAMPLE_HUB,
      restores: [restoreJob("prepared")],
    });
    let preparedCalls = 0;
    const preparedShowRestore = prepared.showRestore;
    prepared.showRestore = async (id, signal) => {
      preparedCalls += 1;
      return preparedShowRestore(id, signal);
    };
    await renderRoute("/hosts/local/restore/rst-1", {
      nodesSource: prepared,
      accessSource: access(),
    });
    await vi.waitFor(() => expect(preparedCalls).toBe(1));
    await vi.advanceTimersByTimeAsync(9500);
    expect(preparedCalls).toBeGreaterThanOrEqual(3);
  });
});
