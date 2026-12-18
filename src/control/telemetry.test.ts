import { describe, expect, it, vi } from "vitest";
import { createTelemetryStream, type TelemetrySourceLike } from "./telemetry";
import type { NodeTelemetrySample } from "../contract/contract";

function sample(nodeId: string, ts: number, cpuPercent = 12): NodeTelemetrySample {
  return {
    node_id: nodeId,
    ts,
    cpu_percent: cpuPercent,
    load1: 0.5,
    load5: 0.4,
    load15: 0.3,
    mem_used_bytes: 1024,
    mem_total_bytes: 4096,
    swap_used_bytes: 0,
    swap_total_bytes: 0,
    disk_used_bytes: 1000,
    disk_total_bytes: 5000,
    net_rx_bps: 100,
    net_tx_bps: 200,
    net_rx_total_bytes: 1000,
    net_tx_total_bytes: 2000,
    uptime_sec: 3600,
  };
}

function fakeSource(): TelemetrySourceLike & { emit(type: string, payload: unknown): void } {
  const listeners = new Map<string, Set<(e: MessageEvent<string>) => void>>();
  return {
    onopen: null,
    onmessage: null,
    onerror: null,
    readyState: 1,
    close: () => {},
    addEventListener(type, fn) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    emit(type, payload) {
      const ev = { data: JSON.stringify(payload) } as MessageEvent<string>;
      listeners.get(type)?.forEach((fn) => fn(ev));
    },
  };
}

describe("TelemetryStream", () => {
  it("seeds samples, enforces maxPoints ring buffer, and deduplicates timestamps", () => {
    const src = fakeSource();
    const stream = createTelemetryStream({ open: () => src, maxPoints: 3 });
    stream.subscribeNode("n1", () => {});

    stream.seed([sample("n1", 10, 10), sample("n1", 20, 20), sample("n1", 30, 30), sample("n1", 40, 40)]);
    expect(stream.series("n1").map((s) => s.ts)).toEqual([20, 30, 40]);
    expect(stream.latest("n1")?.cpu_percent).toBe(40);

    // live event with same ts replaces last sample; older ts is ignored
    src.emit("telemetry", sample("n1", 40, 55));
    expect(stream.latest("n1")?.cpu_percent).toBe(55);
    src.emit("telemetry", sample("n1", 15, 99));
    expect(stream.series("n1").map((s) => s.ts)).toEqual([20, 30, 40]);
  });

  it("notifies only matching node subscribers and tracks connection status", () => {
    const src = fakeSource();
    const stream = createTelemetryStream({ open: () => src });
    const n1Listener = vi.fn();
    const n2Listener = vi.fn();
    const allListener = vi.fn();
    const statusListener = vi.fn();

    stream.subscribeNode("n1", n1Listener);
    stream.subscribeNode("n2", n2Listener);
    stream.subscribeAll(allListener);
    stream.onStatus(statusListener);

    src.onopen?.(new Event("open"));
    expect(stream.status()).toBe("live");
    expect(statusListener).toHaveBeenCalledTimes(1);

    src.emit("telemetry", sample("n1", 100));
    expect(n1Listener).toHaveBeenCalledTimes(1);
    expect(n2Listener).not.toHaveBeenCalled();
    expect(allListener).toHaveBeenCalledTimes(1);
    expect(stream.latestAll().map((s) => s.node_id)).toEqual(["n1"]);
  });
});
