import type { NodeRestoreRemap } from "../../contract/contract";
import type { RestoreJob, SyncJob, SyncRestoreSource } from "./source";

export function createTestSyncRestoreSource(init?: {
  syncs?: SyncJob[];
  restores?: RestoreJob[];
}): SyncRestoreSource & { calls: string[] } {
  let syncs = [...(init?.syncs ?? [])];
  let restores = [...(init?.restores ?? [])];
  const self = {
    calls: [] as string[],
    listSync: async () => syncs,
    showSync: async (id: string) => {
      const j = syncs.find((x) => x.id === id);
      if (!j) throw new Error("not found");
      return j;
    },
    createSync: async (p: { sourceNodeId: string; targets: readonly string[]; objects: readonly { kind: string; name: string }[]; conflict: "reject" | "source_wins" }) => {
      self.calls.push("sync.create");
      const job: SyncJob = {
        id: "sync-" + (syncs.length + 1),
        sourceNodeId: p.sourceNodeId,
        targets: [...p.targets],
        objects: [...p.objects],
        conflict: p.conflict,
        phase: "pending",
        error: "",
        createdBy: "admin",
        createdAt: Math.floor(Date.now() / 1000),
        updatedAt: Math.floor(Date.now() / 1000),
        payloadSha256: "",
        targetResults: p.targets.map((nodeId) => ({ nodeId, phase: "pending", error: "", updatedAt: Math.floor(Date.now() / 1000) })),
      };
      syncs = [job, ...syncs];
      return job;
    },
    cancelSync: async (id: string) => {
      self.calls.push("sync.cancel " + id);
      syncs = syncs.map((j) => (j.id === id ? { ...j, phase: "cancelled" } : j));
    },
    listRestore: async () => restores,
    showRestore: async (id: string) => {
      const j = restores.find((x) => x.id === id);
      if (!j) throw new Error("not found");
      return j;
    },
    createRestore: async (p: {
      sourceNodeId: string;
      targetNodeId: string;
      serviceName: string;
      archive: string;
      contentSha256: string;
      remaps: readonly NodeRestoreRemap[];
    }) => {
      self.calls.push("restore.create");
      const job: RestoreJob = {
        id: "rst-" + (restores.length + 1),
        sourceNodeId: p.sourceNodeId,
        targetNodeId: p.targetNodeId,
        serviceName: p.serviceName,
        archive: p.archive,
        contentSha256: p.contentSha256,
        remaps: [...p.remaps],
        phase: "pending",
        error: "",
        createdBy: "admin",
        createdAt: Math.floor(Date.now() / 1000),
        updatedAt: Math.floor(Date.now() / 1000),
        targetResults: [{ nodeId: p.targetNodeId, phase: "pending", error: "", updatedAt: Math.floor(Date.now() / 1000) }],
      };
      restores = [job, ...restores];
      return job;
    },
    cancelRestore: async (id: string) => {
      self.calls.push("restore.cancel " + id);
      restores = restores.map((j) => (j.id === id ? { ...j, phase: "cancelled" } : j));
    },
  };
  return self;
}
