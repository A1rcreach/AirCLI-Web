import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTelemetryStream } from "./telemetry";
import type { SseSourceLike } from "./sse";
import { ControlError } from "./transport";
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

class FakeSource implements SseSourceLike {
  readyState = 0;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent<string>) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  closed = false;
  private listeners = new Map<string, ((ev: MessageEvent<string>) => void)[]>();

  addEventListener(type: string, listener: (ev: MessageEvent<string>) => void) {
    const arr = this.listeners.get(type) ?? [];
    arr.push(listener);
    this.listeners.set(type, arr);
  }

  emit(type: string, data: unknown) {
    const ev = { data: JSON.stringify(data) } as MessageEvent<string>;
    this.listeners.get(type)?.forEach((fn) => fn(ev));
  }

  open() {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }

  fail() {
    this.readyState = 2;
    this.onerror?.(new Event("error"));
  }

  close() {
    this.closed = true;
    this.readyState = 2;
  }
}

function nth<T>(items: readonly T[], i: number): T {
  const item = items[i];
  if (item === undefined) throw new Error("没有第 " + i + " 项");
  return item;
}

describe("createTelemetryStream", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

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

  it("probe 返回 401 / 403 / AIR-DENIED / AIR-CONTRACT 时立即停止重连", async () => {
    const cases: Array<{ name: string; err: ControlError }> = [
      { name: "401", err: new ControlError(401, "unauthorized", null, null, null) },
      { name: "403", err: new ControlError(403, "forbidden", null, null, null) },
      { name: "AIR-DENIED", err: new ControlError(403, "denied", "AIR-DENIED", null, null) },
      { name: "AIR-CONTRACT", err: new ControlError(409, "mismatch", "AIR-CONTRACT", null, null) },
    ];
    for (const c of cases) {
      const sources: FakeSource[] = [];
      const probe = vi.fn(() => Promise.reject(c.err));
      const stream = createTelemetryStream({
        factory: () => {
          const s = new FakeSource();
          sources.push(s);
          return s;
        },
        probe,
        baseDelayMs: 1000,
        maxDelayMs: 4000,
      });
      stream.subscribeAll(() => undefined);
      nth(sources, 0).fail();
      await Promise.resolve();
      await Promise.resolve();
      vi.advanceTimersByTime(60_000);
      expect(sources, c.name).toHaveLength(1);
      stream.close();
    }
  });

  it("收到永久性 event: error 帧时停止重连并透传结构化错误", () => {
    const errors: unknown[] = [];
    const sources: FakeSource[] = [];
    const stream = createTelemetryStream({
      factory: () => {
        const s = new FakeSource();
        sources.push(s);
        return s;
      },
      baseDelayMs: 1000,
      maxDelayMs: 4000,
      onError: (e) => errors.push(e),
    });
    stream.subscribeAll(() => undefined);
    const es = nth(sources, 0);
    es.open();
    es.emit("error", { code: "AIR-DENIED", detail: "err.detail.authz.denied", request_id: "req-7" });
    es.fail();
    expect(es.closed).toBe(true);
    expect(stream.status()).toBe("error");
    expect(stream.error()).toEqual({ code: "AIR-DENIED", detail: "err.detail.authz.denied", request_id: "req-7" });
    expect(errors).toEqual([{ code: "AIR-DENIED", detail: "err.detail.authz.denied", request_id: "req-7" }]);
    vi.advanceTimersByTime(60_000);
    expect(sources).toHaveLength(1);
    stream.close();
  });

  it("收到瞬态 event: error 帧与裸断开时按退避重连，收到 event: done 正常结束不重连", () => {
    const sources: FakeSource[] = [];
    const stream = createTelemetryStream({
      factory: () => {
        const s = new FakeSource();
        sources.push(s);
        return s;
      },
      baseDelayMs: 1000,
      maxDelayMs: 4000,
    });
    stream.subscribeAll(() => undefined);
    nth(sources, 0).open();
    // Transient error -> reconnects after 1000ms
    nth(sources, 0).emit("error", { code: "AIR-UNAVAILABLE", detail: "err.detail.http.host_unavailable" });
    expect(stream.status()).toBe("reconnecting");
    vi.advanceTimersByTime(1000);
    expect(sources).toHaveLength(2);
    // Bare disconnect -> reconnects after 2000ms (never treated as normal done)
    nth(sources, 1).fail();
    expect(stream.status()).toBe("reconnecting");
    vi.advanceTimersByTime(2000);
    expect(sources).toHaveLength(3);
    // Explicit done -> normal completion, no reconnect
    nth(sources, 2).open();
    nth(sources, 2).emit("done", {});
    nth(sources, 2).fail();
    expect(stream.status()).toBe("done");
    vi.advanceTimersByTime(60_000);
    expect(sources).toHaveLength(3);
    stream.close();
  });
});
