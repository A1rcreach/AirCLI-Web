import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createRealtimeStreamActor,
  type EventSourcePort,
  type StreamStatus,
} from "./realtime-stream-actor";

interface TestFrame {
  readonly id: number;
}

interface TestError {
  readonly code: string;
  readonly fatal: boolean;
}

class MockEventSource implements EventSourcePort {
  readyState = 0;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  closed = false;
  private listeners = new Map<string, ((ev: Event) => void)[]>();

  addEventListener(type: string, listener: (ev: Event) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }

  open() {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }

  sendMessage(raw: string) {
    this.onmessage?.(new MessageEvent("message", { data: raw }));
  }

  emitEvent(type: string, data?: string) {
    const ev = data === undefined ? new Event(type) : new MessageEvent(type, { data });
    this.listeners.get(type)?.forEach((fn) => fn(ev));
  }

  fail(state: 0 | 2 = 2) {
    this.readyState = state;
    this.onerror?.(new Event("error"));
  }

  close() {
    this.closed = true;
    this.readyState = 2;
  }
}

function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`Missing item at index ${index}`);
  return item;
}

describe("RealtimeStreamActor<TFrame, TError>", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("Generation Token + AbortController 对称拆解：reconnect/stop 后旧连接迟到回调与探活全部丢弃", async () => {
    const sources: MockEventSource[] = [];
    const frames: TestFrame[] = [];
    const statuses: StreamStatus<TestError>[] = [];
    const signals: AbortSignal[] = [];
    let rejectProbe!: (err: unknown) => void;

    const actor = createRealtimeStreamActor<TestFrame, TestError>({
      url: () => "/stream",
      open: () => {
        const s = new MockEventSource();
        sources.push(s);
        return s;
      },
      probe: (signal) => {
        signals.push(signal);
        return new Promise((_res, rej) => {
          rejectProbe = rej;
        });
      },
      backoff: { initialMs: 1000, maxMs: 4000 },
      decodeFrame: (raw) => JSON.parse(raw) as TestFrame,
      decodeError: (raw) => JSON.parse(raw) as TestError,
      isPermanentError: (e) => e.fatal,
      classifyProbeError: () => ({ code: "AUTH_LOST", fatal: true }),
      onFrame: (f) => frames.push(f),
      onStatus: (s) => statuses.push(s),
    });

    actor.start();
    const first = at(sources, 0);
    first.fail();
    expect(signals).toHaveLength(1);
    expect(at(signals, 0).aborted).toBe(false);

    // 主动 reconnect：递增 generation、中止旧 probe AbortSignal、关闭旧连接
    actor.reconnect();
    expect(first.closed).toBe(true);
    expect(at(signals, 0).aborted).toBe(true);
    expect(sources).toHaveLength(2);

    // 旧 probe 迟到拒绝与旧连接迟到帧全部丢弃
    rejectProbe(new Error("late 401"));
    await Promise.resolve();
    first.open();
    first.sendMessage(JSON.stringify({ id: 999 }));

    expect(frames).toEqual([]);
    expect(actor.isHalted()).toBe(false);

    // 新连接正常工作
    const second = at(sources, 1);
    second.open();
    second.sendMessage(JSON.stringify({ id: 1 }));
    expect(frames).toEqual([{ id: 1 }]);
    expect(actor.state()).toEqual({ kind: "live" });

    // stop 对称清理并回到 idle
    actor.stop();
    expect(second.closed).toBe(true);
    expect(actor.state()).toEqual({ kind: "idle" });
    actor.dispose();
  });

  it("严格区分永久性错误（进入 terminal-error 停重连）与瞬态错误（按指数退避 + 抖动重连）", () => {
    const sources: MockEventSource[] = [];
    const errors: TestError[] = [];

    const actor = createRealtimeStreamActor<TestFrame, TestError>({
      url: () => "/stream",
      open: () => {
        const s = new MockEventSource();
        sources.push(s);
        return s;
      },
      backoff: { initialMs: 1000, maxMs: 8000, jitterRatio: 0.2, random: () => 0.5 },
      decodeFrame: (raw) => JSON.parse(raw) as TestFrame,
      decodeError: (raw) => JSON.parse(raw) as TestError,
      isPermanentError: (e) => e.fatal,
      onFrame: () => undefined,
      onError: (e) => errors.push(e),
    });

    actor.start();
    // 瞬态错误：退避 1000 * (1 - 0.2 + 0.5 * 0.2) = 900ms
    at(sources, 0).emitEvent("error", JSON.stringify({ code: "TEMP", fatal: false }));
    expect(actor.state().kind).toBe("reconnecting");
    expect(actor.isHalted()).toBe(false);

    vi.advanceTimersByTime(899);
    expect(sources).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sources).toHaveLength(2);

    // 永久错误：立即停机不再重连
    at(sources, 1).emitEvent("error", JSON.stringify({ code: "DENIED", fatal: true }));
    expect(actor.state()).toEqual({
      kind: "terminal-error",
      error: { code: "DENIED", fatal: true },
    });
    expect(actor.isHalted()).toBe(true);
    expect(errors).toEqual([
      { code: "TEMP", fatal: false },
      { code: "DENIED", fatal: true },
    ]);

    vi.advanceTimersByTime(60_000);
    expect(sources).toHaveLength(2);
    actor.dispose();
  });

  it("event: done 进入 done 终态并停止重连；再次 start() 可从终态干净重启", () => {
    const sources: MockEventSource[] = [];
    const onDone = vi.fn();

    const actor = createRealtimeStreamActor<TestFrame, TestError>({
      url: () => "/stream",
      open: () => {
        const s = new MockEventSource();
        sources.push(s);
        return s;
      },
      decodeFrame: (raw) => JSON.parse(raw) as TestFrame,
      decodeError: (raw) => JSON.parse(raw) as TestError,
      isPermanentError: (e) => e.fatal,
      onFrame: () => undefined,
      onDone,
    });

    actor.start();
    at(sources, 0).open();
    at(sources, 0).emitEvent("done");
    expect(actor.state()).toEqual({ kind: "done" });
    expect(actor.isHalted()).toBe(true);
    expect(onDone).toHaveBeenCalledOnce();

    vi.advanceTimersByTime(60_000);
    expect(sources).toHaveLength(1);

    actor.start();
    expect(sources).toHaveLength(2);
    expect(actor.state()).toEqual({ kind: "connecting", attempt: 1 });
    actor.dispose();
  });
});
