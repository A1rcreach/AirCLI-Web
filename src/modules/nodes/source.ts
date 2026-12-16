import type { ControlTransport } from "../../control";
import type {
  NodeDesiredEnvelope,
  NodeHubStatusResult,
  NodeInfo,
  NodeRestoreJob,
  NodeRestoreRemap,
  NodeSyncJob,
  NodeSyncObjectRef,
  NodeTokenCreateResult,
  NodeTokenInfo,
} from "../../contract/contract";

/** Hub 与本机登记状态（node.hub.status） */
export type HubStatus = {
  mode: "on" | "off" | string;
  nodeId: string;
  hubEndpoint: string;
  heartbeatSec: number;
  offlineSec: number;
  caFingerprint: string;
};

export type NodeRecord = {
  id: string;
  name: string;
  labels: Record<string, string>;
  status: string;
  certFp: string;
  joinedAt: number;
  lastSeen: number;
  appliedGeneration: number;
  pendingGeneration: number;
  inventoryAsOf: number;
  inventoryStale: boolean;
  capabilities: readonly string[];
};

export type NodeDetail = {
  node: NodeRecord;
  inventoryJson: string;
};

export type JoinToken = {
  id: string;
  kind: string;
  label: string;
  expiresAt: number;
  usesLeft: number;
  createdBy: string;
  createdAt: number;
  revokedAt: number;
};

/** 创建令牌的一次性结果：明文 token 只在这里出现 */
export type CreatedToken = {
  id: string;
  token: string;
  kind: string;
  label: string;
  expiresAt: number;
  usesLeft: number;
};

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

export type DesiredView = {
  present: boolean;
  envelope: NodeDesiredEnvelope | null;
};

export interface NodesSource {
  hubStatus(signal?: AbortSignal): Promise<HubStatus>;
  enableHub(params: { heartbeatSec: number; offlineSec: number; listen: string }): Promise<HubStatus>;
  disableHub(): Promise<HubStatus>;
  list(signal?: AbortSignal): Promise<readonly NodeRecord[]>;
  show(id: string, signal?: AbortSignal): Promise<NodeDetail>;
  rename(id: string, name: string): Promise<void>;
  setLabels(id: string, labels: Record<string, string>): Promise<void>;
  leave(id: string): Promise<void>;
  revoke(id: string): Promise<void>;
  enroll(params: { hubEndpoint: string; caFingerprint: string; token: string; name: string; labels: Record<string, string> }): Promise<{ nodeId: string; hubEndpoint: string; heartbeatSec: number; offlineSec: number }>;
  listTokens(signal?: AbortSignal): Promise<readonly JoinToken[]>;
  createToken(params: { kind: "once" | "reusable"; label: string; expiresIn: number; uses: number }): Promise<CreatedToken>;
  revokeToken(id: string): Promise<void>;
  getDesired(nodeId: string, signal?: AbortSignal): Promise<DesiredView>;
  submitDesired(nodeId: string, intentsJson: string, ttlSec: number): Promise<NodeDesiredEnvelope>;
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

function mapHub(r: NodeHubStatusResult): HubStatus {
  return {
    mode: r.mode,
    nodeId: r.node_id,
    hubEndpoint: r.hub_endpoint,
    heartbeatSec: r.heartbeat_sec,
    offlineSec: r.offline_sec,
    caFingerprint: r.ca_fingerprint,
  };
}

function mapNode(n: NodeInfo): NodeRecord {
  return {
    id: n.id,
    name: n.name,
    labels: n.labels ?? {},
    status: n.status,
    certFp: n.cert_fp,
    joinedAt: n.joined_at,
    lastSeen: n.last_seen,
    appliedGeneration: n.applied_generation,
    pendingGeneration: n.pending_generation,
    inventoryAsOf: n.inventory_as_of,
    inventoryStale: n.inventory_stale,
    capabilities: n.capabilities ?? [],
  };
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

function mapToken(t: NodeTokenInfo): JoinToken {
  return {
    id: t.id,
    kind: t.kind,
    label: t.label,
    expiresAt: t.expires_at,
    usesLeft: t.uses_left,
    createdBy: t.created_by,
    createdAt: t.created_at,
    revokedAt: t.revoked_at,
  };
}

/** 多节点：全部经 node.*（及目标本机确认时的 service.restore，由页面另调 ServicesSource）。 */
export function createControlNodesSource(transport: ControlTransport): NodesSource {
  return {
    async hubStatus(signal) {
      const { result } = await transport.call<NodeHubStatusResult>("node.hub.status", {}, { signal });
      return mapHub(result);
    },
    async enableHub({ heartbeatSec, offlineSec, listen }) {
      const { result } = await transport.call<NodeHubStatusResult>("node.hub.enable", {
        heartbeat_sec: heartbeatSec,
        offline_sec: offlineSec,
        listen,
      });
      return mapHub(result);
    },
    async disableHub() {
      const { result } = await transport.call<NodeHubStatusResult>("node.hub.disable", {});
      return mapHub(result);
    },
    async list(signal) {
      const { result } = await transport.call<{ nodes: NodeInfo[] }>("node.list", {}, { signal });
      return (result.nodes ?? []).map(mapNode);
    },
    async show(id, signal) {
      const { result } = await transport.call<{ node: NodeInfo; inventory_json: string }>("node.show", { id }, { signal });
      return { node: mapNode(result.node), inventoryJson: result.inventory_json ?? "" };
    },
    async rename(id, name) {
      await transport.call("node.rename", { id, name });
    },
    async setLabels(id, labels) {
      await transport.call("node.labels.set", { id, labels });
    },
    async leave(id) {
      await transport.call("node.leave", { id });
    },
    async revoke(id) {
      await transport.call("node.revoke", { id });
    },
    async enroll({ hubEndpoint, caFingerprint, token, name, labels }) {
      const { result } = await transport.call<{
        node_id: string;
        hub_endpoint: string;
        heartbeat_sec: number;
        offline_sec: number;
      }>("node.enroll", {
        hub_endpoint: hubEndpoint,
        ca_fingerprint: caFingerprint,
        token,
        name,
        labels,
      });
      return {
        nodeId: result.node_id,
        hubEndpoint: result.hub_endpoint,
        heartbeatSec: result.heartbeat_sec,
        offlineSec: result.offline_sec,
      };
    },
    async listTokens(signal) {
      const { result } = await transport.call<{ tokens: NodeTokenInfo[] }>("node.token.list", {}, { signal });
      return (result.tokens ?? []).map(mapToken);
    },
    async createToken({ kind, label, expiresIn, uses }) {
      const { result } = await transport.call<NodeTokenCreateResult>("node.token.create", {
        kind,
        label,
        expires_in: expiresIn,
        uses,
      });
      return {
        id: result.id,
        token: result.token,
        kind: result.kind,
        label: result.label,
        expiresAt: result.expires_at,
        usesLeft: result.uses_left,
      };
    },
    async revokeToken(id) {
      await transport.call("node.token.revoke", { id });
    },
    async getDesired(nodeId, signal) {
      const { result } = await transport.call<{ present: boolean; envelope: NodeDesiredEnvelope }>("node.desired.get", { node_id: nodeId }, { signal });
      return { present: result.present, envelope: result.present ? result.envelope : null };
    },
    async submitDesired(nodeId, intentsJson, ttlSec) {
      const { result } = await transport.call<{ envelope: NodeDesiredEnvelope }>("node.desired.submit", {
        node_id: nodeId,
        intents_json: intentsJson,
        ttl_sec: ttlSec,
      });
      return result.envelope;
    },
    async listSync(signal) {
      const { result } = await transport.call<{ jobs: NodeSyncJob[] }>("node.sync.list", {}, { signal });
      return (result.jobs ?? []).map(mapSync);
    },
    async showSync(id, signal) {
      const { result } = await transport.call<NodeSyncJob>("node.sync.show", { id }, { signal });
      return mapSync(result);
    },
    async createSync({ sourceNodeId, targets, objects, conflict }) {
      const { result } = await transport.call<{ job: NodeSyncJob }>("node.sync.create", {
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
      const { result } = await transport.call<{ jobs: NodeRestoreJob[] }>("node.restore.list", {}, { signal });
      return (result.jobs ?? []).map(mapRestore);
    },
    async showRestore(id, signal) {
      const { result } = await transport.call<NodeRestoreJob>("node.restore.show", { id }, { signal });
      return mapRestore(result);
    },
    async createRestore(params) {
      const { result } = await transport.call<{ job: NodeRestoreJob }>("node.restore.create", {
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
