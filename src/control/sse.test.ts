import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createReconnectingSse,
  isFatalSseProbeError,
  sseErrorPayloadFromControlError,
  type SseErrorPayload,
  type SseSourceLike,
  type SseStatus,
} from "./sse";
import { ControlError } from "./transport";

class FakeSource implements SseSourceLike {
  readyState = 0;
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent<string>) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  closed = false;
  close() {
    this.closed = true;
    this.readyState = 2;
  }
  open() {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }
  /** 裸断开：浏览器报错但不带协议载荷 */
  fail(state: 0 | 2 = 2) {
    this.readyState = state;
    this.onerror?.(new Event("error"));
  }
}

function deferred<T>() {
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((_resolve, rej) => {
    reject = rej;
  });
  return { promise, reject };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function harness(options: { probe?: () => Promise<unknown>; takeover?: "closed-only" | "always" } = {}) {
  const sources: FakeSource[] = [];
  const statuses: SseStatus[] = [];
  const errors: SseErrorPayload[] = [];
  const sse = createReconnectingSse({
    url: () => "/api/events",
    open: () => {
      const s = new FakeSource();
      sources.push(s);
      return s;
    },
    probe: options.probe,
    takeover: options.takeover ?? "always",
    backoff: { initialMs: 1000, maxMs: 4000 },
    onMessage: () => undefined,
    onStatus: (s) => statuses.push(s),
    onError: (e) => errors.push(e),
  });
  sse.ensureOpen();
  return { sse, sources, statuses, errors };
}

function nth(sources: readonly FakeSource[], i: number): FakeSource {
  const s = sources[i];
  if (!s) throw new Error("没有第 " + i + " 个连接");
  return s;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("isFatalSseProbeError", () => {
  it("识别 401 / 403 / AIR-DENIED / contractMismatch，忽略普通错误", () => {
    expect(isFatalSseProbeError(new ControlError(401, "u", null, null, null))).toBe(true);
    expect(isFatalSseProbeError(new ControlError(403, "f", null, null, null))).toBe(true);
    expect(isFatalSseProbeError(new ControlError(403, "d", "AIR-DENIED", null, null))).toBe(true);
    expect(isFatalSseProbeError(new ControlError(409, "m", "AIR-CONTRACT", null, null))).toBe(true);
    expect(isFatalSseProbeError(new ControlError(500, "x", "AIR-INTERNAL", null, null))).toBe(false);
    expect(isFatalSseProbeError(new Error("401"))).toBe(false);
    expect(isFatalSseProbeError(null)).toBe(false);
  });
});

describe("sseErrorPayloadFromControlError", () => {
  it("沿用信封的错误码、文案键与 request_id；信封缺失时 401 / 403 归为 AIR-DENIED", () => {
    expect(
      sseErrorPayloadFromControlError(
        new ControlError(401, "err.detail.http.not_signed_in", "AIR-DENIED", "req-1", null, {
          key: "err.detail.http.not_signed_in",
        }),
      ),
    ).toEqual({ code: "AIR-DENIED", detail: "err.detail.http.not_signed_in", request_id: "req-1" });
    expect(sseErrorPayloadFromControlError(new ControlError(403, "Forbidden", null, null, null))).toEqual({
      code: "AIR-DENIED",
      detail: "",
    });
    expect(
      sseErrorPayloadFromControlError(
        new ControlError(409, "err.detail.contract", "AIR-CONTRACT", "", null, { key: "err.detail.contract" }),
      ),
    ).toEqual({ code: "AIR-CONTRACT", detail: "err.detail.contract" });
  });
});

describe("致命 probe 错误", () => {
  const cases: Array<{ name: string; err: ControlError; payload: SseErrorPayload }> = [
    {
      name: "401",
      err: new ControlError(401, "err.detail.http.not_signed_in", "AIR-DENIED", "req-401", null, {
        key: "err.detail.http.not_signed_in",
      }),
      payload: { code: "AIR-DENIED", detail: "err.detail.http.not_signed_in", request_id: "req-401" },
    },
    {
      name: "403（无信封）",
      err: new ControlError(403, "Forbidden", null, null, null),
      payload: { code: "AIR-DENIED", detail: "" },
    },
    {
      name: "AIR-DENIED",
      err: new ControlError(403, "err.detail.authz.denied", "AIR-DENIED", "req-403", null, { key: "err.detail.authz.denied" }),
      payload: { code: "AIR-DENIED", detail: "err.detail.authz.denied", request_id: "req-403" },
    },
    {
      name: "AIR-CONTRACT",
      err: new ControlError(409, "err.detail.contract", "AIR-CONTRACT", null, null, { key: "err.detail.contract" }),
      payload: { code: "AIR-CONTRACT", detail: "err.detail.contract" },
    },
  ];

  for (const takeover of ["always", "closed-only"] as const) {
    it("probe 抛出致命错误时进入 error 终态，写入 lastError 并只回调一次 onError（takeover=" + takeover + "）", async () => {
      for (const c of cases) {
        const probe = vi.fn(() => Promise.reject(c.err));
        const { sse, sources, statuses, errors } = harness({ probe, takeover });
        nth(sources, 0).open();
        nth(sources, 0).fail(2);
        await flush();

        expect(probe, c.name).toHaveBeenCalledTimes(1);
        expect(statuses.at(-1), c.name).toBe("error");
        expect(sse.isHalted(), c.name).toBe(true);
        expect(sse.lastError(), c.name).toEqual(c.payload);
        expect(errors, c.name).toEqual([c.payload]);

        // 旧连接迟到的裸断开不得把终态改回 reconnecting，也不得再次回调
        nth(sources, 0).fail(2);
        vi.advanceTimersByTime(60_000);
        expect(statuses.at(-1), c.name).toBe("error");
        expect(sources, c.name).toHaveLength(1);
        expect(errors, c.name).toHaveLength(1);
        sse.close();
      }
    });
  }

  it("probe 抛出非致命错误时不写 lastError、不回调 onError，继续按退避重连", async () => {
    const probe = vi.fn(() => Promise.reject(new ControlError(503, "unavailable", "AIR-UNAVAILABLE", null, null)));
    const { sse, sources, errors } = harness({ probe });
    nth(sources, 0).fail(2);
    await flush();
    expect(sse.lastError()).toBeNull();
    expect(errors).toEqual([]);
    vi.advanceTimersByTime(1000);
    expect(sources).toHaveLength(2);
    sse.close();
  });

  it("probe 未返回期间已 close()：迟到的致命错误不写 lastError、不回调陈旧 onError", async () => {
    const d = deferred<unknown>();
    const probe = vi.fn(() => d.promise);
    const { sse, sources, statuses, errors } = harness({ probe });
    nth(sources, 0).fail(2);
    expect(probe).toHaveBeenCalledTimes(1);
    sse.close();
    d.reject(new ControlError(401, "unauthorized", "AIR-DENIED", null, null));
    await flush();
    expect(statuses.at(-1)).toBe("connecting");
    expect(sse.lastError()).toBeNull();
    expect(errors).toEqual([]);
    vi.advanceTimersByTime(60_000);
    expect(sources).toHaveLength(1);
  });

  it("probe 未返回期间已 reconnect()：旧探活的致命错误不影响新连接", async () => {
    const d = deferred<unknown>();
    const probe = vi.fn(() => d.promise);
    const { sse, sources, statuses, errors } = harness({ probe });
    nth(sources, 0).fail(2);
    sse.reconnect();
    expect(sources).toHaveLength(2);
    nth(sources, 1).open();
    d.reject(new ControlError(403, "denied", "AIR-DENIED", null, null));
    await flush();
    expect(statuses.at(-1)).toBe("live");
    expect(sse.isHalted()).toBe(false);
    expect(sse.lastError()).toBeNull();
    expect(errors).toEqual([]);
    sse.close();
  });

  it("退避已到期并重建连接后，旧探活迟到的致命错误被丢弃", async () => {
    const d = deferred<unknown>();
    const probe = vi.fn(() => d.promise);
    const { sse, sources, statuses, errors } = harness({ probe });
    nth(sources, 0).fail(2);
    vi.advanceTimersByTime(1000);
    expect(sources).toHaveLength(2);
    nth(sources, 1).open();
    d.reject(new ControlError(401, "unauthorized", "AIR-DENIED", null, null));
    await flush();
    expect(statuses.at(-1)).toBe("live");
    expect(sse.lastError()).toBeNull();
    expect(errors).toEqual([]);
    sse.close();
  });
});
