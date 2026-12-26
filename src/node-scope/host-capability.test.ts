import { describe, expect, it } from "vitest";
import {
  evaluateHostCapability,
  resolveHostDirectory,
  resolveTargetHostEntry,
  snapshotFromHostRecord,
  type HostDirectoryRecord,
} from "./index";

function makeNode(partial: Partial<HostDirectoryRecord> & { id: string }): HostDirectoryRecord {
  return {
    name: partial.name ?? partial.id,
    labels: {},
    status: "online",
    inventoryStale: false,
    appliedGeneration: 1,
    pendingGeneration: 1,
    hostCapabilities: [],
    hostCapabilitiesAsOf: 1_766_000_000,
    hostCapabilitiesStale: false,
    ...partial,
  };
}

describe("evaluateHostCapability", () => {
  it("ready 观测放行且不产生提示或阻塞", () => {
    const verdict = evaluateHostCapability(
      { capabilities: [{ kind: "docker", state: "ready" }], stale: false, asOf: 1_766_000_000 },
      "docker",
    );
    expect(verdict).toEqual({
      kind: "docker",
      state: "ready",
      blocked: false,
      stale: false,
      observedState: "ready",
    });
  });

  it.each([
    ["not_installed", "nodes.hostCapability.blocked.not_installed"],
    ["stopped", "nodes.hostCapability.blocked.stopped"],
    ["unreachable", "nodes.hostCapability.blocked.unreachable"],
  ] as const)("非过期 %s 观测精准阻塞并返回原因键 %s", (state, reasonKey) => {
    const verdict = evaluateHostCapability(
      { capabilities: [{ kind: "docker", state }], stale: false, asOf: 1_766_000_000 },
      "docker",
    );
    expect(verdict).toEqual({
      kind: "docker",
      state,
      blocked: true,
      stale: false,
      observedState: state,
      reasonKey,
      reasonParams: { runtime: "docker" },
    });
  });

  it("快照过期（stale=true）即使曾观测为 stopped 也不死锁按钮，改为提示现场核对", () => {
    const verdict = evaluateHostCapability(
      { capabilities: [{ kind: "docker", state: "stopped" }], stale: true, asOf: 1_766_000_000 },
      "docker",
    );
    expect(verdict.blocked).toBe(false);
    expect(verdict.stale).toBe(true);
    expect(verdict.state).toBe("stale");
    expect(verdict.reasonKey).toBe("nodes.hostCapability.hint.stale");
  });

  it("从未上报（asOf=0）视作过期，不死锁按钮", () => {
    const verdict = evaluateHostCapability(
      { capabilities: [], stale: false, asOf: 0 },
      "systemd",
    );
    expect(verdict.blocked).toBe(false);
    expect(verdict.stale).toBe(true);
    expect(verdict.state).toBe("stale");
    expect(verdict.reasonKey).toBe("nodes.hostCapability.hint.stale");
  });

  it("快照未过期但未包含该引擎观测时不死锁按钮，提示尚未上报", () => {
    const verdict = evaluateHostCapability(
      { capabilities: [{ kind: "systemd", state: "ready" }], stale: false, asOf: 1_766_000_000 },
      "docker",
    );
    expect(verdict.blocked).toBe(false);
    expect(verdict.stale).toBe(true);
    expect(verdict.state).toBe("unknown");
    expect(verdict.reasonKey).toBe("nodes.hostCapability.hint.unknown");
  });

  it("快照为 null / undefined（加载中或无权读目录）既不阻塞也不报 stale 噪音", () => {
    expect(evaluateHostCapability(null, "docker")).toEqual({
      kind: "docker",
      state: "unknown",
      blocked: false,
      stale: false,
    });
    expect(evaluateHostCapability(undefined, "docker").stale).toBe(false);
    expect(snapshotFromHostRecord(undefined)).toBeNull();
  });
});

describe("resolveTargetHostEntry", () => {
  it("单机模式下 nodeId=null 命中 id=local", () => {
    const dir = resolveHostDirectory({
      hubMode: "off",
      hubNodeId: undefined,
      nodes: [makeNode({ id: "local", labels: { role: "standalone" } })],
      localHostId: "local",
    });
    expect(resolveTargetHostEntry(dir, null)?.id).toBe("local");
  });

  it("Hub 集群模式下 nodeId=null 命中 role=hub 本机，非空命中对应远端 Spoke", () => {
    const dir = resolveHostDirectory({
      hubMode: "on",
      hubNodeId: "hub-1",
      nodes: [
        makeNode({ id: "hub-1", labels: { role: "hub" } }),
        makeNode({ id: "edge-1", labels: { role: "spoke" } }),
      ],
      localHostId: "local",
    });
    expect(resolveTargetHostEntry(dir, null)?.id).toBe("hub-1");
    expect(resolveTargetHostEntry(dir, "edge-1")?.id).toBe("edge-1");
    expect(resolveTargetHostEntry(dir, "missing")).toBeUndefined();
  });
});
