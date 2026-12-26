import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestFleetSource, SAMPLE_HUB } from "../fleet/testing";
import { createTestSyncRestoreSource } from "./testing";
import { jobReallySucceeded, restoreReadyToConfirm } from "./model";
import type { RestoreJob } from "./source";

function access(extra: Record<string, ReturnType<typeof verdict>> = {}) {
  return createTestFactSource({
    ops: {
      "node.list": verdict(true),
      "node.hub.status": verdict(true),
      "node.sync.list": verdict(true),
      "node.sync.show": verdict(true),
      "node.sync.create": verdict(true),
      "node.sync.cancel": verdict(true),
      "node.restore.list": verdict(true),
      "node.restore.show": verdict(true),
      "node.restore.create": verdict(true),
      "node.restore.cancel": verdict(true),
      "service.restore": verdict(true),
      ...extra,
    },
  });
}

function sampleRestoreJob(patch: Partial<RestoreJob> = {}): RestoreJob {
  return {
    id: "rst-1",
    sourceNodeId: "n1",
    targetNodeId: SAMPLE_HUB.nodeId,
    serviceName: "web",
    archive: "/var/backups/web.tar.gz",
    contentSha256: "abc123",
    remaps: [],
    phase: "prepared",
    error: "",
    createdBy: "admin",
    createdAt: 1_700_000_000,
    updatedAt: 1_700_000_010,
    targetResults: [{ nodeId: SAMPLE_HUB.nodeId, phase: "staged", error: "", updatedAt: 1_700_000_010 }],
    ...patch,
  };
}

describe("同步成功判定", () => {
  it("jobReallySucceeded 要求每个目标 applied", () => {
    expect(jobReallySucceeded("succeeded", [{ phase: "applied" }, { phase: "applied" }])).toBe(true);
    expect(jobReallySucceeded("succeeded", [{ phase: "applied" }, { phase: "staged" }])).toBe(false);
    expect(jobReallySucceeded("succeeded", [])).toBe(false);
  });

  it("详情在未全部 applied 时不把 Hub 记账当成功", async () => {
    const syncRestoreSource = createTestSyncRestoreSource({
      syncs: [
        {
          id: "sync-1",
          sourceNodeId: "n1",
          targets: ["n2"],
          objects: [{ kind: "service", name: "web" }],
          conflict: "reject",
          phase: "succeeded",
          error: "",
          createdBy: "admin",
          createdAt: 1,
          updatedAt: 2,
          payloadSha256: "sha",
          targetResults: [{ nodeId: "n2", phase: "staged", error: "", updatedAt: 2 }],
        },
      ],
    });
    await renderRoute("/hosts/local/sync/sync-1", {
      fleetSource: createTestFleetSource({ hub: SAMPLE_HUB }),
      syncRestoreSource,
      accessSource: access(),
    });
    expect(await screen.findByText("未全部应用")).toBeTruthy();
  });
});

describe("恢复任务与目标确认", () => {
  it("restoreReadyToConfirm 仅在未终态且存在 staged 目标时为真", () => {
    expect(restoreReadyToConfirm("prepared", [{ phase: "staged" }])).toBe(true);
    expect(restoreReadyToConfirm("succeeded", [{ phase: "staged" }])).toBe(false);
    expect(restoreReadyToConfirm("prepared", [{ phase: "applied" }])).toBe(false);
  });

  it("本机即目标且已 staged 时呈现确认恢复按钮", async () => {
    const syncRestoreSource = createTestSyncRestoreSource({
      restores: [sampleRestoreJob()],
    });
    await renderRoute("/hosts/local/restore/rst-1", {
      fleetSource: createTestFleetSource({ hub: SAMPLE_HUB }),
      syncRestoreSource,
      accessSource: access(),
    });
    expect(await screen.findByRole("button", { name: /确认恢复（本机即目标）/ })).toBeTruthy();
  });
});
