import type { ControlTransport } from "../../control";
import type {
  HostCapability,
  NodeDesiredEnvelope,
  NodeHubStatusResult,
  NodeInfo,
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
  hostCapabilities: readonly HostCapability[];
  hostCapabilitiesAsOf: number;
  hostCapabilitiesStale: boolean;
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

export interface FleetSource {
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
  submitDesired(nodeId: string, intentsJson: string, ttlSec: number): Promise<NodeDesiredEnvelope>;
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
    hostCapabilities: n.host_capabilities ?? [],
    hostCapabilitiesAsOf: n.host_capabilities_as_of ?? 0,
    hostCapabilitiesStale: Boolean(n.host_capabilities_stale),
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

export function createControlFleetSource(transport: ControlTransport): FleetSource {
  return {
    async hubStatus(signal) {
      const { result } = await transport.call("node.hub.status", {}, { signal });
      return mapHub(result);
    },
    async enableHub({ heartbeatSec, offlineSec, listen }) {
      const { result } = await transport.call("node.hub.enable", {
        heartbeat_sec: heartbeatSec,
        offline_sec: offlineSec,
        listen,
      });
      return mapHub(result);
    },
    async disableHub() {
      const { result } = await transport.call("node.hub.disable", {});
      return mapHub(result);
    },
    async list(signal) {
      const { result } = await transport.call("node.list", {}, { signal });
      return (result.nodes ?? []).map(mapNode);
    },
    async show(id, signal) {
      const { result } = await transport.call("node.show", { id }, { signal });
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
      const { result } = await transport.call("node.enroll", {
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
      const { result } = await transport.call("node.token.list", {}, { signal });
      return (result.tokens ?? []).map(mapToken);
    },
    async createToken({ kind, label, expiresIn, uses }) {
      const { result } = await transport.call("node.token.create", {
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
    async submitDesired(nodeId, intentsJson, ttlSec) {
      const { result } = await transport.call("node.desired.submit", {
        node_id: nodeId,
        intents_json: intentsJson,
        ttl_sec: ttlSec,
      });
      return result.envelope;
    },
  };
}

declare module "../../ports/sources-context" {
  interface AppSourceRegistry {
    fleet: FleetSource;
  }
}
