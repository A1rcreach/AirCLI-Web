import { describe, expect, it, vi } from "vitest";
import { createTelemetryStream, type TelemetrySourceLike } from "./telemetry";
import type { NodeTelemetrySnapshot } from "../contract/contract";

function snapshot(nodeId: string, ts: number, cpuPercent?: number): NodeTelemetrySnapshot {
  return {
    node_id: nodeId,
    ts,
    online: true,
    ...(cpuPercent !== undefined ? { cpu_percent: cpuPercent } : {}),
    load1: 0.4,
    load5: 0.3,
    load15: 0.2,
    mem_used_bytes: 1024,
    mem_total_bytes: 4096,
    disk_used_bytes: 2048,
    disk_total_bytes: 8192,
    net_rx_bps: 100,
    net_tx_bps: 200,
    net_rx_total_bytes: 1000,
    net_tx_total_bytes: 2000,
    uptime_sec: 3600,
  };
}

class FakeSource implements TelemetrySourceLike {
  onopen: ((ev: Event) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  closed = false;
  private listeners = new Map<string, ((ev: MessageEvent) => void)[]>();

  addEventListener(type: string, listener: (ev: MessageEvent) => void) {
    const arr = this.listeners.get(type) ?? [];
    arr.push(listener);
    this.listeners.set(type, arr);
  }

  emit(type: string, data: unknown) {
    const ev = { data: JSON.stringify(data) } as MessageEvent;
    this.listeners.get(type)?.forEach((fn) => fn(ev));
  }

  open() {
    this.onopen?.(new Event("open"));
  }

  fail() {
    this.onerror?.(new Event("error"));
  }

  close() {
    this.closed = true;
  }
}

describe("createTelemetryStream", () => {
  it("seeds snapshots, preserves missing fields as undefined, and pushes live updates", () => {
    const sources: FakeSource[] = [];
    const stream = createTelemetryStream({
      factory: () => {
        const s = new FakeSource();
        sources.push(s);
        return s;
      },
      maxPoints: 3,
    });

    stream.seed([snapshot("node-a", 100)]);
    expect(stream.latest("node-a")?.cpu_percent).toBeUndefined();
    expect(stream.series("node-a")[0]?.cpu_avg).toBeUndefined();

    const onAll = vi.fn();
    const unsub = stream.subscribeAll(onAll);
    expect(sources).toHaveLength(1);
    const es = sources[0];
    if (!es) throw new Error("expected EventSource instance");
    es.open();
    expect(stream.status()).toBe("live");

    es.emit("telemetry", snapshot("node-a", 102, 42));
    es.emit("telemetry", snapshot("node-a", 104, 55));
    es.emit("telemetry", snapshot("node-a", 106, 60));

    expect(stream.latest("node-a")?.cpu_percent).toBe(60);
    expect(stream.series("node-a")).toHaveLength(3);
    expect(stream.series("node-a").map((p) => p.cpu_avg)).toEqual([42, 55, 60]);
    expect(onAll).toHaveBeenCalledTimes(3);

    unsub();
    expect(es.closed).toBe(true);
    stream.close();
  });
});
