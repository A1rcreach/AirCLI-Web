import { describe, expect, it, vi } from "vitest";
import { fingerprint } from "../contract/contract";
import { createContractGuard } from "./contract-guard";
import { ControlError, createControlTransport, type ControlResponseMeta } from "./transport";

type Reply = { status?: number; body?: unknown; fail?: boolean };

function fetchWith(reply: (url: string) => Reply) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = reply(url);
    if (r.fail) throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200 });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}
const headersOf = (init: RequestInit | undefined) => init?.headers as Record<string, string>;
const MISMATCH = { code: "AIR-CONTRACT", message: 'the console was built for contract "a", this service speaks "b" (reload the console)', request_id: "r1" };

describe("传输层的契约头", () => {
  it("每个请求都带 X-AirCreach-Contract：op、登录、登出和 GET /api/contract；默认是 src/contract 的指纹", async () => {
    const { fetchImpl, calls } = fetchWith((url) => ({ body: { result: url.endsWith("/api/login") ? { account: "zhu", expires_at: 1 } : url.endsWith("/api/contract") ? { fingerprint, contract: {} } : {} } }));
    const t = createControlTransport({ fetchImpl });
    expect(t.fingerprint).toBe(fingerprint);
    expect(fingerprint).toMatch(/^[0-9a-f]{64}$/);
    await t.call("system.status");
    await t.login({ account: "zhu", password: "pw" });
    await t.logout();
    expect(await t.contract()).toBe(fingerprint);
    expect(calls.map((c) => [c.url, c.init.method, headersOf(c.init)["X-AirCreach-Contract"]])).toEqual([
      ["/api/op/system.status", "POST", fingerprint],
      ["/api/login", "POST", fingerprint],
      ["/api/logout", "POST", fingerprint],
      ["/api/contract", "GET", fingerprint],
    ]);
    expect(calls[3]?.init.body).toBeUndefined();
    expect(headersOf(calls[3]?.init)["X-AirCreach-Request"]).toBeUndefined();
  });

  it("错误信封 {code, message, request_id}：按 code 判断，契约不一致（AIR-CONTRACT，409）在错误和元信息里都标出来，消息文字里写什么都不影响", async () => {
    const replies: Record<string, Reply> = {
      "/api/op/service.list": { status: 409, body: { error: MISMATCH } },
      "/api/op/service.show": { status: 409, body: { error: { code: "AIR-CONFLICT", message: "contract mismatch: but it is a plain conflict", request_id: "" } } },
      "/api/op/service.logs": { status: 500, body: { error: { code: "AIR-INTERNAL", message: "internal error", request_id: "r2" } } },
      "/api/op/service.stats": { status: 401, body: { error: { message: "not signed in", request_id: "" } } },
    };
    const t = createControlTransport({ fetchImpl: fetchWith((url) => replies[url] ?? {}).fetchImpl, fingerprint: "a" });
    const metas: ControlResponseMeta[] = [];
    t.onResponse((m) => metas.push(m));
    const errs = await Promise.all((["service.list", "service.show", "service.logs", "service.stats"] as const).map((op) => t.call(op).then(() => null, (e: unknown) => e as ControlError)));
    expect(errs.map((e) => e && [e.code, e.message, e.requestId, e.contractMismatch])).toEqual([
      ["AIR-CONTRACT", MISMATCH.message, "r1", true],
      ["AIR-CONFLICT", "contract mismatch: but it is a plain conflict", null, false],
      ["AIR-INTERNAL", "internal error", "r2", false],
      [null, "not signed in", null, false],
    ]);
    expect(metas.map((m) => m.contractMismatch)).toEqual([true, false, false, false]);
  });
});

describe("契约守卫", () => {
  it("打开时核对：一致是 ok，不一致是 connect 的 mismatch（带控制服务的指纹）；每次核对都发请求，缓存交给浏览器", async () => {
    let theirs = "a";
    const { fetchImpl, calls } = fetchWith(() => ({ body: { result: { fingerprint: theirs, contract: {} } } }));
    const ok = createContractGuard(createControlTransport({ fetchImpl, fingerprint: "a" }));
    expect(ok.state()).toEqual({ kind: "checking" });
    ok.check();
    await vi.waitFor(() => expect(ok.state()).toEqual({ kind: "ok" }));
    expect(calls.map((c) => [c.url, c.init.cache, headersOf(c.init)["If-None-Match"]])).toEqual([["/api/contract", undefined, undefined]]);
    ok.check();
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    theirs = "b";
    const stale = createContractGuard(createControlTransport({ fetchImpl, fingerprint: "a" }));
    const seen = vi.fn();
    stale.subscribe(seen);
    stale.check();
    await vi.waitFor(() => expect(stale.state()).toEqual({ kind: "mismatch", ours: "a", theirs: "b", when: "connect" }));
    expect(seen).toHaveBeenCalled();
  });

  it("连不上时是 unreachable，重试再核对", async () => {
    let down = true;
    const { fetchImpl } = fetchWith(() => (down ? { fail: true } : { body: { result: { fingerprint: "a", contract: {} } } }));
    const guard = createContractGuard(createControlTransport({ fetchImpl, fingerprint: "a" }));
    guard.check();
    await vi.waitFor(() => expect(guard.state().kind).toBe("unreachable"));
    down = false;
    guard.check();
    await vi.waitFor(() => expect(guard.state()).toEqual({ kind: "ok" }));
  });

  it("用着时任一请求被 409 AIR-CONTRACT 拒：切到 request 的 mismatch，再去问控制服务现在的指纹", async () => {
    let served = "a";
    const { fetchImpl } = fetchWith((url) => (url.endsWith("/api/contract") ? { body: { result: { fingerprint: served, contract: {} } } } : url.endsWith("/api/op/system.health") ? { status: 409, body: { error: MISMATCH } } : { body: { result: {} } }));
    const transport = createControlTransport({ fetchImpl, fingerprint: "a" });
    const guard = createContractGuard(transport);
    guard.check();
    await vi.waitFor(() => expect(guard.state()).toEqual({ kind: "ok" }));
    await transport.call("system.status");
    expect(guard.state()).toEqual({ kind: "ok" });
    served = "b";
    await expect(transport.call("system.health")).rejects.toMatchObject({ contractMismatch: true });
    expect(guard.state()).toMatchObject({ kind: "mismatch", when: "request" });
    await vi.waitFor(() => expect(guard.state()).toEqual({ kind: "mismatch", ours: "a", theirs: "b", when: "request" }));
  });
});
