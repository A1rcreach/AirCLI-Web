import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createControlEventStream, type ControlEvent, type EventSourceLike } from "./events";
import { ControlError } from "./transport";

class FakeSource implements EventSourceLike {
  readyState = 0;
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent<string>) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  closed = false;
  private listeners = new Map<string, ((e: MessageEvent<string>) => void)[]>();
  constructor(readonly url: string) {}
  addEventListener(type: string, listener: (e: MessageEvent<string>) => void) {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
  }
  emit(type: string, data: unknown) {
    const ev = { data: JSON.stringify(data) } as MessageEvent<string>;
    this.listeners.get(type)?.forEach((fn) => fn(ev));
  }
  close() {
    this.closed = true;
    this.readyState = 2;
  }
  open() {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }
  send(e: Partial<ControlEvent> & { seq: number }) {
    this.onmessage?.({ data: JSON.stringify({ ts: 1, kind: "service.updated", subject: "web", data: "", ...e }) } as MessageEvent<string>);
  }
  /** 浏览器报错：CONNECTING 是它自己会重连，CLOSED 是被拒、不再重连 */
  fail(state: 0 | 2) {
    this.readyState = state;
    this.onerror?.(new Event("error"));
  }
}

function nth<T>(items: readonly T[], i: number): T {
  const item = items[i];
  if (item === undefined) throw new Error("没有第 " + i + " 项");
  return item;
}

function harness(extra: { probe?: () => Promise<unknown> } = {}) {
  const sources: FakeSource[] = [];
  const stream = createControlEventStream({
    base: "http://control",
    fingerprint: "fp/1",
    backoff: { initialMs: 1000, maxMs: 4000 },
    open: (url) => {
      const s = new FakeSource(url);
      sources.push(s);
      return s;
    },
    ...extra,
  });
  return { stream, sources };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("事件流封装", () => {
  it("第一个订阅者打开流（契约指纹放在 ?contract=），最后一个走了就关；没人订阅时不连", () => {
    const { stream, sources } = harness();
    expect(sources).toHaveLength(0);
    const a = stream.subscribe(() => undefined);
    const b = stream.subscribe(() => undefined);
    expect(sources.map((s) => s.url)).toEqual(["http://control/api/events?contract=fp%2F1"]);
    expect(stream.status()).toBe("connecting");
    nth(sources, 0).open();
    expect(stream.status()).toBe("live");
    a();
    expect(nth(sources, 0).closed).toBe(false);
    b();
    expect(nth(sources, 0).closed).toBe(true);
    expect(stream.status()).toBe("connecting");
  });

  it("主机工作区把当前节点写进 ?node=", () => {
    const sources: FakeSource[] = [];
    const stream = createControlEventStream({
      base: "http://control",
      fingerprint: "fp/1",
      node: () => "spoke-1",
      open: (url) => {
        const s = new FakeSource(url);
        sources.push(s);
        return s;
      },
    });
    stream.subscribe(() => undefined);
    expect(sources.map((s) => s.url)).toEqual(["http://control/api/events?contract=fp%2F1&node=spoke-1"]);
  });

  it("data 是 api.Event 的 JSON；同一个 seq 只送一次，坏数据跳过", () => {
    const { stream, sources } = harness();
    const got: ControlEvent[] = [];
    stream.subscribe((e) => got.push(e));
    const s = nth(sources, 0);
    s.open();
    s.send({ seq: 1, kind: "service.phase_changed", subject: "web", data: '{"phase":"failed","previous":"running"}' });
    s.send({ seq: 1 });
    s.send({ seq: 2 });
    s.onmessage?.({ data: "not json" } as MessageEvent<string>);
    expect(got.map((e) => [e.seq, e.kind, e.subject])).toEqual([[1, "service.phase_changed", "web"], [2, "service.updated", "web"]]);
    expect(JSON.parse(nth(got, 0).data)).toEqual({ phase: "failed", previous: "running" });
  });

  it("连接断了、浏览器自己在重连（CONNECTING）时只报状态，不重建；重新打开后回到 live", () => {
    const { stream, sources } = harness();
    stream.subscribe(() => undefined);
    const seen: string[] = [];
    stream.onStatus(() => seen.push(stream.status()));
    nth(sources, 0).open();
    nth(sources, 0).fail(0);
    expect(stream.status()).toBe("reconnecting");
    vi.advanceTimersByTime(60_000);
    expect(sources).toHaveLength(1);
    nth(sources, 0).open();
    expect(seen).toEqual(["live", "reconnecting", "live"]);
  });

  it("被拒（CLOSED）后探一下控制服务，按退避重建并带 ?since= 续传；成功打开后退避清零", async () => {
    const probe = vi.fn(() => Promise.reject(new Error("401")));
    const { stream, sources } = harness({ probe });
    stream.subscribe(() => undefined);
    nth(sources, 0).open();
    nth(sources, 0).send({ seq: 7 });
    nth(sources, 0).fail(2);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(nth(sources, 0).closed).toBe(true);
    vi.advanceTimersByTime(999);
    expect(sources).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(nth(sources, 1).url).toBe("http://control/api/events?contract=fp%2F1&since=7");
    nth(sources, 1).fail(2);
    vi.advanceTimersByTime(1999);
    expect(sources).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(sources).toHaveLength(3);
    nth(sources, 2).fail(2);
    vi.advanceTimersByTime(4000);
    expect(sources).toHaveLength(4);
    nth(sources, 3).fail(2);
    vi.advanceTimersByTime(3999);
    expect(sources).toHaveLength(4);
    vi.advanceTimersByTime(1);
    expect(sources).toHaveLength(5);
    nth(sources, 4).open();
    nth(sources, 4).fail(2);
    vi.advanceTimersByTime(1000);
    expect(sources).toHaveLength(6);
    expect(stream.status()).toBe("reconnecting");
  });

  it("probe 返回 401 / 403 / AIR-DENIED / AIR-CONTRACT 时立即停止重连", async () => {
    const cases: Array<{ name: string; err: ControlError }> = [
      { name: "401", err: new ControlError(401, "unauthorized", null, null, null) },
      { name: "403", err: new ControlError(403, "forbidden", null, null, null) },
      { name: "AIR-DENIED", err: new ControlError(403, "denied", "AIR-DENIED", null, null) },
      { name: "AIR-CONTRACT", err: new ControlError(409, "mismatch", "AIR-CONTRACT", null, null) },
    ];
    for (const c of cases) {
      const probe = vi.fn(() => Promise.reject(c.err));
      const { stream, sources } = harness({ probe });
      stream.subscribe(() => undefined);
      nth(sources, 0).fail(2);
      await Promise.resolve();
      await Promise.resolve();
      vi.advanceTimersByTime(60_000);
      expect(sources, c.name).toHaveLength(1);
    }
  });

  it("重连补发的旧事件（seq 不大于已收到的）被去掉；取消订阅会取消待定的重连", () => {
    const { stream, sources } = harness();
    const got: number[] = [];
    const off = stream.subscribe((e) => got.push(e.seq));
    nth(sources, 0).open();
    nth(sources, 0).send({ seq: 5 });
    nth(sources, 0).fail(2);
    vi.advanceTimersByTime(1000);
    nth(sources, 1).open();
    nth(sources, 1).send({ seq: 5 });
    nth(sources, 1).send({ seq: 6 });
    expect(got).toEqual([5, 6]);
    nth(sources, 1).fail(2);
    off();
    vi.advanceTimersByTime(60_000);
    expect(sources).toHaveLength(2);
  });

  it("收到永久性 event: error 帧时停止重连并透传结构化错误", () => {
    for (const code of ["AIR-DENIED", "AIR-NOT-FOUND", "AIR-INVALID", "AIR-CONFLICT", "AIR-CONTRACT"]) {
      const seenErrors: unknown[] = [];
      const sources: FakeSource[] = [];
      const stream = createControlEventStream({
        base: "http://control",
        fingerprint: "fp/1",
        backoff: { initialMs: 1000, maxMs: 4000 },
        onError: (e) => seenErrors.push(e),
        open: (url) => {
          const s = new FakeSource(url);
          sources.push(s);
          return s;
        },
      });
      stream.subscribe(() => undefined);
      const s = nth(sources, 0);
      s.open();
      s.emit("error", { code, detail: "err.detail.test", request_id: "req-1" });
      // Subsequent browser onerror after close must not trigger reconnect.
      s.fail(2);
      expect(s.closed, code).toBe(true);
      expect(stream.status(), code).toBe("error");
      expect(stream.error(), code).toEqual({ code, detail: "err.detail.test", request_id: "req-1" });
      expect(seenErrors, code).toEqual([{ code, detail: "err.detail.test", request_id: "req-1" }]);
      vi.advanceTimersByTime(60_000);
      expect(sources, code).toHaveLength(1);
    }
  });

  it("收到瞬态 event: error 帧时透传错误并按退避重连", () => {
    const seenErrors: unknown[] = [];
    const sources: FakeSource[] = [];
    const stream = createControlEventStream({
      base: "http://control",
      fingerprint: "fp/1",
      backoff: { initialMs: 1000, maxMs: 4000 },
      onError: (e) => seenErrors.push(e),
      open: (url) => {
        const s = new FakeSource(url);
        sources.push(s);
        return s;
      },
    });
    stream.subscribe(() => undefined);
    const s = nth(sources, 0);
    s.open();
    s.send({ seq: 3 });
    s.emit("error", { code: "AIR-UNAVAILABLE", detail: "err.detail.http.host_unavailable", request_id: "req-9" });
    expect(s.closed).toBe(true);
    expect(stream.status()).toBe("reconnecting");
    expect(stream.error()).toEqual({ code: "AIR-UNAVAILABLE", detail: "err.detail.http.host_unavailable", request_id: "req-9" });
    expect(seenErrors).toHaveLength(1);
    vi.advanceTimersByTime(999);
    expect(sources).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sources).toHaveLength(2);
    expect(nth(sources, 1).url).toBe("http://control/api/events?contract=fp%2F1&since=3");
  });

  it("收到 event: done 帧视为正常结束，关闭流且不重连", () => {
    const { stream, sources } = harness();
    stream.subscribe(() => undefined);
    const s = nth(sources, 0);
    s.open();
    s.emit("done", {});
    s.fail(2);
    expect(s.closed).toBe(true);
    expect(stream.status()).toBe("done");
    vi.advanceTimersByTime(60_000);
    expect(sources).toHaveLength(1);
  });
});
