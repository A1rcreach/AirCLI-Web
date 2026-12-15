import { describe, expect, it, vi } from "vitest";
import { createControlTransport } from "../control";
import { createControlSessionSource } from "./source";
import { parseLoginSearch, safeRedirect } from "./redirect";

function fakeFetch(responses: Record<string, { status: number; body: unknown }>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = responses[url] ?? { status: 404, body: { error: { message: "not found" } } };
    return new Response(JSON.stringify(r.body), { status: r.status, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

describe("会话", () => {
  it("登录走 /api/login，带请求头，返回账号与到期时间", async () => {
    const { fetchImpl, calls } = fakeFetch({ "/api/login": { status: 200, body: { result: { account: "zhu", expires_at: 1700000000 } } } });
    const session = createControlSessionSource(createControlTransport({ fetchImpl }));
    expect(await session.login({ account: "zhu", password: "pw" })).toEqual({ account: "zhu", expiresAt: 1700000000 });
    expect(calls[0]?.init.method).toBe("POST");
    expect((calls[0]?.init.headers as Record<string, string>)["X-AirCreach-Request"]).toBe("1");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ account: "zhu", password: "pw" });
  });

  it("结束账号的全部会话走 identity.session.revoke_all，参数是账号名", async () => {
    const { fetchImpl, calls } = fakeFetch({ "/api/op/identity.session.revoke_all": { status: 200, body: { result: { ok: true } } } });
    await createControlSessionSource(createControlTransport({ fetchImpl })).revokeAll("li");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ account: "li" });
  });

  it("登录被拒时抛出带状态的错误，但不算会话失效", async () => {
    const { fetchImpl } = fakeFetch({ "/api/login": { status: 403, body: { error: { code: "AIR-DENIED", message: "sign-in refused", request_id: "r-9" } } } });
    const session = createControlSessionSource(createControlTransport({ fetchImpl }));
    const signedOut = vi.fn();
    session.onSignedOut(signedOut);
    await expect(session.login({ account: "zhu", password: "x" })).rejects.toMatchObject({ status: 403, code: "AIR-DENIED", requestId: "r-9" });
    expect(signedOut).not.toHaveBeenCalled();
  });

  it("任一请求 401 即通知会话失效；之后才订阅的也会立刻收到", async () => {
    const { fetchImpl } = fakeFetch({ "/api/op/system.status": { status: 401, body: { error: { message: "not signed in" } } } });
    const transport = createControlTransport({ fetchImpl });
    const session = createControlSessionSource(transport);
    const early = vi.fn();
    session.onSignedOut(early);
    await expect(transport.call("system.status")).rejects.toMatchObject({ status: 401 });
    expect(early).toHaveBeenCalledTimes(1);
    const late = vi.fn();
    session.onSignedOut(late);
    expect(late).toHaveBeenCalledTimes(1);
  });

  it("回跳地址只接受站内路径", () => {
    expect(safeRedirect("/audit?x=1")).toBe("/audit?x=1");
    for (const bad of ["//evil.com", "https://evil.com", "/\\evil", "/login", "/login?redirect=/x", undefined, 3]) expect(safeRedirect(bad)).toBe("/overview");
    expect(parseLoginSearch({ redirect: "/identity/accounts" })).toEqual({ redirect: "/identity/accounts" });
    expect(parseLoginSearch({ redirect: "//evil.com" })).toEqual({});
  });
});
