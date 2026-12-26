import { describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { evaluate } from "./model";
import { AccessStore } from "./store";
import { createTestFactSource, verdict } from "./testing";
import { createControlTransport, ControlError } from "../control";
import { createControlFactSource } from "./control-source";

const ctx = { online: true, webReadOnly: false };

describe("evaluate 判定顺序", () => {
  it("未连接只挡写，读照常可用", () => {
    expect(evaluate(verdict(true, "read"), { ...ctx, online: false }).state).toBe("available");
    expect(evaluate(verdict(true, "write"), { ...ctx, online: false })).toEqual({ state: "unavailable", cause: { kind: "offline" } });
  });
  it("只读模式只挡写，且先于策略", () => {
    expect(evaluate(verdict(false, "write"), { ...ctx, webReadOnly: true })).toEqual({ state: "unavailable", cause: { kind: "read-only" } });
    expect(evaluate(verdict(true, "read"), { ...ctx, webReadOnly: true }).state).toBe("available");
  });
  it("自助操作：只读模式放行，未连接仍挡", () => {
    expect(evaluate(verdict(true, "self_service"), { ...ctx, webReadOnly: true })).toEqual({ state: "available", confirm: "none", effect: "self_service" });
    expect(evaluate(verdict(true, "self_service"), { ...ctx, online: false })).toEqual({ state: "unavailable", cause: { kind: "offline" } });
  });
  it("策略拒绝带原因码；允许时带确认档位", () => {
    expect(evaluate(verdict(false, "read", "none", "no-rule"), ctx)).toEqual({ state: "unavailable", cause: { kind: "policy", code: "no-rule" } });
    expect(evaluate(verdict(true, "write", "critical"), ctx)).toEqual({ state: "available", confirm: "critical", effect: "write" });
    expect(evaluate(undefined, ctx).state).toBe("pending");
  });
});

describe("AccessStore", () => {
  it("快照前待定；未知 op 拒绝为 unknown-op；更高修订号触发重取并清资源缓存", async () => {
    const source = createTestFactSource({ ops: { "service.list": verdict(true) } });
    const store = new AccessStore(source);
    expect(store.availability({ op: "service.list" }).state).toBe("pending");
    await store.refresh();
    expect(store.availability({ op: "service.list" }).state).toBe("available");
    expect(store.availability({ op: "host_user.list" })).toEqual({ state: "unavailable", cause: { kind: "policy", code: "unknown-op" } });
    source.replace({ revision: 2, ops: new Map([["service.list", verdict(false)]]) });
    source.emit({ revision: 2, online: true });
    await vi.waitFor(() => expect(store.availability({ op: "service.list" }).state).toBe("unavailable"));
  });
  it("资源级裁决走 access.check 并缓存", async () => {
    const source = createTestFactSource({ ops: { "service.restart@nginx.service": verdict(true, "write", "standard") } });
    const store = new AccessStore(source);
    await store.refresh();
    expect(store.availability({ op: "service.restart", resource: "nginx.service" }).state).toBe("pending");
    await vi.waitFor(() => expect(store.availability({ op: "service.restart", resource: "nginx.service" })).toEqual({ state: "available", confirm: "standard", effect: "write" }));
    store.availability({ op: "service.restart", resource: "nginx.service" });
    expect(source.checks).toHaveLength(1);
  });
  it("同一轮里要的资源级裁决合成一次 access.check，超过 200 条分批", async () => {
    const ops: Record<string, ReturnType<typeof verdict>> = {};
    for (let i = 0; i < 450; i++) ops["service.restart@u" + i] = verdict(true, "write", "standard");
    const source = createTestFactSource({ ops });
    const store = new AccessStore(source);
    await store.refresh();
    for (let i = 0; i < 450; i++) store.availability({ op: "service.restart", resource: "u" + i });
    await vi.waitFor(() => expect(store.availability({ op: "service.restart", resource: "u449" }).state).toBe("available"));
    expect(source.checks.map((c) => c.length)).toEqual([200, 200, 50]);
    expect(store.availability({ op: "service.restart", resource: "u0" }).state).toBe("available");
  });
  it("断开连接只影响写", async () => {
    const source = createTestFactSource({ ops: { "service.list": verdict(true, "read"), "service.restart": verdict(true, "write") } });
    const store = new AccessStore(source);
    await store.refresh();
    source.emit({ revision: null, online: false });
    expect(store.availability({ op: "service.list" }).state).toBe("available");
    expect(store.availability({ op: "service.restart" }).state).toBe("unavailable");
  });
  it("切换节点时刷新带入 node、跨节点未就绪返回 pending、且从契约识别节点本地操作", async () => {
    const source = createTestFactSource({ ops: { "service.list": verdict(true, "read"), "access.show": verdict(true, "read") } });
    const store = new AccessStore(source);
    await store.refresh();
    expect(source.snapshots).toEqual([undefined]);
    expect(store.availability({ op: "service.list" }).state).toBe("available");

    let resolveRemote!: () => void;
    const origSnapshot = source.snapshot;
    source.snapshot = async (node?: string) => {
      await new Promise<void>((r) => {
        resolveRemote = r;
      });
      return origSnapshot(node);
    };

    store.setNode("spoke-1");
    // While spoke-1 snapshot is still in flight, node-local ops must be pending (not leaking hub verdict),
    // whereas global ops continue to use the snapshot.
    expect(store.availability({ op: "service.list" }).state).toBe("pending");
    expect(store.availability({ op: "access.show" }).state).toBe("available");

    source.replace({ revision: 2, ops: new Map([["service.list", verdict(false, "read", "none", "no-rule")], ["access.show", verdict(true, "read")]]) });
    resolveRemote();
    await vi.waitFor(() => expect(store.availability({ op: "service.list" })).toEqual({ state: "unavailable", cause: { kind: "policy", code: "no-rule" } }));
    expect(source.snapshots).toEqual([undefined, "spoke-1"]);
    expect(source.checks).toHaveLength(0);
    // Refresh preserves current node
    source.snapshot = origSnapshot;
    await store.refresh();
    expect(source.snapshots).toEqual([undefined, "spoke-1", "spoke-1"]);
    expect(source.checks).toHaveLength(0);
  });
  it("临时授权到期时间触发自动刷新", async () => {
    vi.useFakeTimers();
    try {
      const nowSec = Math.floor(Date.now() / 1000);
      const source = createTestFactSource({ ops: { "service.list": verdict(true, "read") }, expiresAt: nowSec + 5 });
      const store = new AccessStore(source);
      await store.refresh();
      expect(source.snapshots).toHaveLength(1);
      source.replace({ revision: 2, ops: new Map([["service.list", verdict(false, "read", "none", "no-rule")]]), expiresAt: undefined });
      await vi.advanceTimersByTimeAsync(5500);
      expect(source.snapshots).toHaveLength(2);
      expect(store.availability({ op: "service.list" }).state).toBe("unavailable");
      store.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("控制服务的传输与事实来源", () => {
  it("请求头、确认令牌、信封与修订号广播", async () => {
    const calls: [string, RequestInit][] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push([url, init]);
      return new Response(JSON.stringify({ result: { authz_revision: 7, caller: { account: "zhu", roles: ["member"] }, web_read_only: true, ops: { "service.list": { allow: true, effect: "read", confirm: "none" } } }, authz_revision: 7 }), { status: 200 });
    }) as unknown as typeof fetch;
    const transport = createControlTransport({ fetchImpl, confirmTier: (op) => (op === "service.restart" ? "critical" : "none") });
    const seen: (number | null)[] = [];
    transport.onResponse((m) => seen.push(m.authzRevision));
    const snap = await createControlFactSource(transport).snapshot();
    expect(calls[0]?.[0]).toBe("/api/op/access.capabilities");
    expect((calls[0]?.[1].headers as Record<string, string>)["X-AirCreach-Request"]).toBe("1");
    expect(snap.revision).toBe(7);
    expect(snap.webReadOnly).toBe(true);
    expect(seen).toEqual([7]);
    await transport.call("service.restart", { name: "app" });
    expect((calls[1]?.[1].headers as Record<string, string>)["X-AirCreach-Confirm"]).toBe("critical:service.restart");
  });
  it("access.check 条目带 Need.node 写成 node_id", async () => {
    const bodies: unknown[] = [];
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ result: { authz_revision: 1, results: [{ allow: true, effect: "read", confirm: "none" }] }, authz_revision: 1 }), { status: 200 });
    }) as unknown as typeof fetch;
    const transport = createControlTransport({ fetchImpl, confirmTier: () => "none" });
    await createControlFactSource(transport).check([{ op: "host_user.show", resource: "bob", node: "spoke-1" }]);
    expect(bodies[0]).toEqual({ items: [{ op: "host_user.show", resource: "bob", node_id: "spoke-1" }] });
  });
  it("错误体转成 ControlError，网络错误视为离线", async () => {
    const t1 = createControlTransport({ fetchImpl: (async () => new Response(JSON.stringify({ error: { code: "AIR-DENIED", text: { key: "err.detail.denied" }, request_id: "r1" } }), { status: 403 })) as unknown as typeof fetch });
    await expect(t1.call("system.status")).rejects.toMatchObject({ status: 403, text: { key: "err.detail.denied" }, requestId: "r1" });
    const t2 = createControlTransport({ fetchImpl: (async () => { throw new TypeError("network"); }) as unknown as typeof fetch });
    const err = await t2.call("system.status").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ControlError);
    expect((err as ControlError).offline).toBe(true);
  });
});

describe("架构", () => {
  const src = join(import.meta.dirname, "..");
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  const rel = (f: string) => relative(src, f).replace(/\\/g, "/");
  const runtime = walk(src).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !rel(f).startsWith("testing/"));
  it("运行时代码不引用权限测试替身", () => {
    expect(runtime.filter((f) => /access\/testing/.test(readFileSync(f, "utf8"))).map(rel)).toEqual([]);
  });
  it("access 之外只经 access/index 引用（视图组件已剥离至 domain-ui/access）", () => {
    const bad = runtime.filter((f) => !rel(f).startsWith("access/")).filter((f) => /from\s+["'][^"']*access\/(?!index\b)[^"']+["']/.test(readFileSync(f, "utf8")));
    expect(bad.map(rel)).toEqual([]);
  });
  it("只有传输层直接请求 /api/（op、会话入口与会话通道）；契约只声明路径常量，也只有传输层用它", () => {
    const bad = runtime.filter((f) => !rel(f).startsWith("control/") && !rel(f).startsWith("contract/")).filter((f) => /["'`]\/api\/|SessionChannelPath/.test(readFileSync(f, "utf8")));
    expect(bad.map(rel)).toEqual([]);
  });
});
