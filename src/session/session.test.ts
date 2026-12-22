import { describe, expect, it, vi } from "vitest";
import { createControlTransport } from "../control";
import { createControlSessionSource } from "./source";
import { parseLoginSearch, safeRedirect } from "./redirect";

function fakeFetch(responses: Record<string, { status: number; body: unknown }>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = responses[url] ?? { status: 404, body: { error: { code: "AIR-NOT-FOUND", text: { key: "err.detail.not_found" } } } };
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
    const { fetchImpl } = fakeFetch({ "/api/login": { status: 403, body: { error: { code: "AIR-DENIED", text: { key: "err.detail.denied" }, request_id: "r-9" } } } });
    const session = createControlSessionSource(createControlTransport({ fetchImpl }));
    const signedOut = vi.fn();
    session.onSignedOut(signedOut);
    await expect(session.login({ account: "zhu", password: "x" })).rejects.toMatchObject({ status: 403, code: "AIR-DENIED", requestId: "r-9" });
    expect(signedOut).not.toHaveBeenCalled();
  });

  it("任一请求 401 即通知会话失效；之后才订阅的也会立刻收到", async () => {
    const { fetchImpl } = fakeFetch({ "/api/op/system.status": { status: 401, body: { error: { code: "AIR-DENIED", text: { key: "err.detail.http.not_signed_in" } } } } });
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

  it("并发多次 401 只通知一次；重新登录成功后重置失效状态，再次 401 可正常触发", async () => {
    let authed = false;
    const fetchImpl = (async (url: string) => {
      if (url === "/api/login") {
        authed = true;
        return new Response(JSON.stringify({ result: { account: "zhu", expires_at: 1700000000 } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify(authed ? { result: { ok: true } } : { error: { code: "AIR-DENIED", text: { key: "err.detail.http.not_signed_in" } } }), {
        status: authed ? 200 : 401,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;

    const transport = createControlTransport({ fetchImpl });
    const session = createControlSessionSource(transport);
    const onOut = vi.fn();
    session.onSignedOut(onOut);

    await Promise.allSettled([transport.call("system.status"), transport.call("system.status")]);
    expect(onOut).toHaveBeenCalledTimes(1);

    await session.login({ account: "zhu", password: "pw" });
    const afterLogin = vi.fn();
    session.onSignedOut(afterLogin);
    expect(afterLogin).not.toHaveBeenCalled();

    authed = false;
    await expect(transport.call("system.status")).rejects.toMatchObject({ status: 401 });
    expect(onOut).toHaveBeenCalledTimes(2);
    expect(afterLogin).toHaveBeenCalledTimes(1);
  });

  it("回跳地址只接受站内路径", () => {
    expect(safeRedirect("/governance/audit?x=1")).toBe("/governance/audit?x=1");
    for (const bad of ["//evil.com", "https://evil.com", "/\\evil", "/login", "/login?redirect=/x", undefined, 3]) expect(safeRedirect(bad)).toBe("/overview");
    expect(parseLoginSearch({ redirect: "/governance/identity/accounts" })).toEqual({ redirect: "/governance/identity/accounts" });
    expect(parseLoginSearch({ redirect: "//evil.com" })).toEqual({});
  });
});
