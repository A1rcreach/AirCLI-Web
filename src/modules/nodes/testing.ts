import type {
  CreatedToken,
  HubStatus,
  JoinToken,
  NodeDetail,
  NodeRecord,
  NodesSource,
  RestoreJob,
  SyncJob,
} from "./source";
import type { NodeRestoreRemap } from "../../contract/contract";
import { LOCAL_HOST_ID } from "../../routing";

export const SAMPLE_HUB: HubStatus = {
  mode: "on",
  nodeId: "hub-1",
  hubEndpoint: "192.168.1.10:7443",
  heartbeatSec: 30,
  offlineSec: 90,
  caFingerprint: "e787c73edcd7cbffe6aa44e4935cd3d529377ba0c3d6fb736586edc20b03e389",
};

export function sampleNode(partial: Partial<NodeRecord> & { id: string }): NodeRecord {
  return {
    name: partial.name ?? partial.id,
    labels: {},
    status: "online",
    certFp: "abcd",
    joinedAt: 1_700_000_000,
    lastSeen: 1_766_000_000,
    appliedGeneration: 1,
    pendingGeneration: 1,
    inventoryAsOf: 1_766_000_000,
    inventoryStale: false,
    hostCapabilities: [{ kind: "docker", state: "ready" }], hostCapabilitiesAsOf: 1, hostCapabilitiesStale: false,
    ...partial,
  };
}

export function createTestNodesSource(init?: {
  hub?: HubStatus;
  nodes?: NodeRecord[];
  tokens?: JoinToken[];
  syncs?: SyncJob[];
  restores?: RestoreJob[];
  /** 按节点 id 给出 node.show 的 inventory_json */
  inventory?: (id: string) => string;
}): NodesSource & { calls: string[]; lastCreatedToken: CreatedToken | null } {
  let hub = { ...(init?.hub ?? SAMPLE_HUB) };
  let nodes = [...(init?.nodes ?? [sampleNode({ id: "n1", name: "edge-a" }), sampleNode({ id: "n2", name: "edge-b", status: "offline", inventoryStale: true })])];
  let tokens = [...(init?.tokens ?? [])];
  let syncs = [...(init?.syncs ?? [])];
  let restores = [...(init?.restores ?? [])];
  const self = {
    calls: [] as string[],
    lastCreatedToken: null as CreatedToken | null,
    hubStatus: async () => hub,
    enableHub: async (p: { heartbeatSec: number; offlineSec: number; listen: string }) => {
      self.calls.push("hub.enable");
      hub = { ...hub, mode: "on", hubEndpoint: p.listen, heartbeatSec: p.heartbeatSec, offlineSec: p.offlineSec, caFingerprint: hub.caFingerprint || "ca-fp" };
      return hub;
    },
    disableHub: async () => {
      self.calls.push("hub.disable");
      hub = { ...hub, mode: "off" };
      return hub;
    },
    list: async () => nodes,
    show: async (id: string): Promise<NodeDetail> => {
      if (id === LOCAL_HOST_ID) {
        if (hub.mode === "on" && hub.nodeId) {
          const hubNode = nodes.find((n) => n.id === hub.nodeId);
          if (hubNode) {
            return {
              node: hubNode,
              inventoryJson: init?.inventory !== undefined ? init.inventory(hubNode.id) : "",
            };
          }
        }
        return {
          node: sampleNode({
            id: LOCAL_HOST_ID,
            name: "localhost",
            labels: { role: "standalone", os: "linux", arch: "amd64" },
            certFp: "",
            joinedAt: 0,
            appliedGeneration: 0,
            pendingGeneration: 0,
            inventoryAsOf: 0,
            inventoryStale: false,
            hostCapabilities: [], hostCapabilitiesAsOf: 0, hostCapabilitiesStale: true,
          }),
          inventoryJson: init?.inventory !== undefined ? init.inventory(LOCAL_HOST_ID) : "",
        };
      }
      const node = nodes.find((n) => n.id === id);
      if (!node) throw new Error("not found");
      return { node, inventoryJson: init?.inventory !== undefined ? init.inventory(id) : JSON.stringify({ services: [{ name: "web", home: "services", runtime: "docker", origin: "managed", installed: true, phase: "running", ports: [8080] }] }) };
    },
    rename: async (id: string, name: string) => {
      self.calls.push("rename " + id);
      nodes = nodes.map((n) => (n.id === id ? { ...n, name } : n));
    },
    setLabels: async (id: string, labels: Record<string, string>) => {
      self.calls.push("labels " + id);
      nodes = nodes.map((n) => (n.id === id ? { ...n, labels } : n));
    },
    leave: async (id: string) => {
      self.calls.push("leave " + id);
      nodes = nodes.filter((n) => n.id !== id);
    },
    revoke: async (id: string) => {
      self.calls.push("revoke " + id);
      nodes = nodes.map((n) => (n.id === id ? { ...n, status: "revoked" } : n));
    },
    enroll: async (p: { hubEndpoint: string; caFingerprint: string; token: string; name: string; labels: Record<string, string> }) => {
      self.calls.push("enroll");
      hub = { ...hub, mode: "off", nodeId: "local-1", hubEndpoint: p.hubEndpoint, caFingerprint: p.caFingerprint };
      return { nodeId: "local-1", hubEndpoint: p.hubEndpoint, heartbeatSec: 30, offlineSec: 90 };
    },
    listTokens: async () => tokens,
    createToken: async (p: { kind: "once" | "reusable"; label: string; expiresIn: number; uses: number }) => {
      self.calls.push("token.create");
      const created: CreatedToken = {
        id: "tok-" + (tokens.length + 1),
        token: "JOIN-SECRET-ONCE",
        kind: p.kind,
        label: p.label,
        expiresAt: Math.floor(Date.now() / 1000) + p.expiresIn,
        usesLeft: p.uses,
      };
      tokens = [
        ...tokens,
        {
          id: created.id,
          kind: created.kind,
          label: created.label,
          expiresAt: created.expiresAt,
          usesLeft: created.usesLeft,
          createdBy: "admin",
          createdAt: Math.floor(Date.now() / 1000),
          revokedAt: 0,
        },
      ];
      self.lastCreatedToken = created;
      return created;
    },
    revokeToken: async (id: string) => {
      self.calls.push("token.revoke " + id);
      tokens = tokens.map((x) => (x.id === id ? { ...x, revokedAt: Math.floor(Date.now() / 1000) } : x));
    },
    submitDesired: async (nodeId: string, intentsJson: string, ttlSec: number) => {
      self.calls.push("desired.submit " + nodeId);
      const node = nodes.find((n) => n.id === nodeId);
      if (node?.status === "offline") throw new Error("node offline");
      const nextGen = (node ? Math.max(node.pendingGeneration, node.appliedGeneration) : 0) + 1;
      nodes = nodes.map((n) => (n.id === nodeId ? { ...n, pendingGeneration: nextGen } : n));
      return {
        node_id: nodeId,
        generation: nextGen,
        issued_at: Math.floor(Date.now() / 1000),
        expires_at: Math.floor(Date.now() / 1000) + ttlSec,
        intents_json: intentsJson,
        signature: "sig",
      };
    },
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
