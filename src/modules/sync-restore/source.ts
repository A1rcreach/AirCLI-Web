import type { ControlTransport } from "../../control";
import type {
  NodeRestoreJob,
  NodeRestoreRemap,
  NodeSyncJob,
  NodeSyncObjectRef,
} from "../../contract/contract";

export type TargetResult = {
  nodeId: string;
  phase: string;
  error: string;
  updatedAt: number;
};

export type SyncJob = {
  id: string;
  sourceNodeId: string;
  targets: readonly string[];
  objects: readonly { kind: string; name: string }[];
  conflict: string;
  phase: string;
  error: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
  payloadSha256: string;
  targetResults: readonly TargetResult[];
};

export type RestoreJob = {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  serviceName: string;
  archive: string;
  contentSha256: string;
  remaps: readonly NodeRestoreRemap[];
  phase: string;
  error: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
  targetResults: readonly TargetResult[];
};

export interface SyncRestoreSource {
  listSync(signal?: AbortSignal): Promise<readonly SyncJob[]>;
  showSync(id: string, signal?: AbortSignal): Promise<SyncJob>;
  createSync(params: { sourceNodeId: string; targets: readonly string[]; objects: readonly NodeSyncObjectRef[]; conflict: "reject" | "source_wins" }): Promise<SyncJob>;
  cancelSync(id: string): Promise<void>;
  listRestore(signal?: AbortSignal): Promise<readonly RestoreJob[]>;
  showRestore(id: string, signal?: AbortSignal): Promise<RestoreJob>;
  createRestore(params: {
    sourceNodeId: string;
    targetNodeId: string;
    serviceName: string;
    archive: string;
    contentSha256: string;
    remaps: readonly NodeRestoreRemap[];
  }): Promise<RestoreJob>;
  cancelRestore(id: string): Promise<void>;
}

function mapTarget(t: { node_id: string; phase: string; error: string; updated_at: number }): TargetResult {
  return { nodeId: t.node_id, phase: t.phase, error: t.error, updatedAt: t.updated_at };
}

function mapSync(j: NodeSyncJob): SyncJob {
  return {
    id: j.id,
    sourceNodeId: j.source_node_id,
    targets: j.targets ?? [],
    objects: (j.objects ?? []).map((o) => ({ kind: o.kind, name: o.name })),
    conflict: j.conflict,
    phase: j.phase,
    error: j.error,
    createdBy: j.created_by,
    createdAt: j.created_at,
    updatedAt: j.updated_at,
    payloadSha256: j.payload_sha256,
    targetResults: (j.target_results ?? []).map(mapTarget),
  };
}

function mapRestore(j: NodeRestoreJob): RestoreJob {
  return {
    id: j.id,
    sourceNodeId: j.source_node_id,
    targetNodeId: j.target_node_id,
    serviceName: j.service_name,
    archive: j.archive,
    contentSha256: j.content_sha256,
    remaps: j.remaps ?? [],
    phase: j.phase,
    error: j.error,
    createdBy: j.created_by,
    createdAt: j.created_at,
    updatedAt: j.updated_at,
    targetResults: (j.target_results ?? []).map(mapTarget),
  };
}

export function createControlSyncRestoreSource(transport: ControlTransport): SyncRestoreSource {
  return {
    async listSync(signal) {
      const { result } = await transport.call("node.sync.list", {}, { signal });
      return (result.jobs ?? []).map(mapSync);
    },
    async showSync(id, signal) {
      const { result } = await transport.call("node.sync.show", { id }, { signal });
      return mapSync(result);
    },
    async createSync({ sourceNodeId, targets, objects, conflict }) {
      const { result } = await transport.call("node.sync.create", {
        source_node_id: sourceNodeId,
        targets: [...targets],
        objects: objects.map((o) => ({ kind: o.kind, name: o.name })),
        conflict,
      });
      return mapSync(result.job);
    },
    async cancelSync(id) {
      await transport.call("node.sync.cancel", { id });
    },
    async listRestore(signal) {
      const { result } = await transport.call("node.restore.list", {}, { signal });
      return (result.jobs ?? []).map(mapRestore);
    },
    async showRestore(id, signal) {
      const { result } = await transport.call("node.restore.show", { id }, { signal });
      return mapRestore(result);
    },
    async createRestore(params) {
      const { result } = await transport.call("node.restore.create", {
        source_node_id: params.sourceNodeId,
        target_node_id: params.targetNodeId,
        service_name: params.serviceName,
        archive: params.archive,
        content_sha256: params.contentSha256,
        remaps: [...params.remaps],
      });
      return mapRestore(result.job);
    },
    async cancelRestore(id) {
      await transport.call("node.restore.cancel", { id });
    },
  };
}

declare module "../../ports/sources-context" {
  interface AppSourceRegistry {
    syncRestore: SyncRestoreSource;
  }
}
