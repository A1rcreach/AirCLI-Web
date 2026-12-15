import { describe, expect, it } from "vitest";
import { createCtlTransport } from "../ctl";
import { createCtlSettingSource, SettingRejected } from "../settings";
import { createCtlPluginSource } from "../modules/plugins/ctl-source";
import { createCtlNotificationSource } from "../modules/notifications/source";
import { createCtlFactSource } from "../access";
import { createCtlSystemSource } from "../modules/system/source";
import { createCtlFactorySource } from "../modules/identity/factory";

type Handler = (op: string, body: Record<string, unknown>) => { status?: number; result?: unknown; error?: { message: string; code?: string } };

function transportWith(handler: Handler, confirm: Record<string, "none" | "click" | "hold"> = {}) {
  const calls: { op: string; body: Record<string, unknown>; confirm: string | undefined }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const op = url.split("/").pop() ?? "";
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    calls.push({ op, body, confirm: (init.headers as Record<string, string>)["X-AirCreach-Confirm"] });
    const r = handler(op, body);
    return new Response(JSON.stringify(r.error ? { error: r.error } : { result: r.result }), { status: r.status ?? 200 });
  }) as unknown as typeof fetch;
  return { transport: createCtlTransport({ fetchImpl, confirmTier: (op) => confirm[op] ?? "none" }), calls };
}

const show = { account: "zhu", catalog_digest: "d1", revision: 3, values: { "ui.theme": "glass", "not.a.key": 1 }, policies: { "ui.confirm_hold_ms": { floor: 1500, updated_by: "admin", updated_at: 1_765_000_000 } }, system_effective: { "plugin.allow_forms": false } };

describe("出厂模板提示的 CTL 实现", () => {
  const wire = { digest: "d9", version: 3, current_version: 4, added: ["notify.list"], dropped: null, state: "pending" };
  it("只有 pending 才是待处理提示；dismissed / adopted 视为没有；忽略带摘要与确认头", async () => {
    let state = "pending";
    const { transport, calls } = transportWith((op) => (op === "policy.factory.show" ? { result: { ...wire, state } } : { result: { message: "ok" } }), { "policy.factory.dismiss": "click" });
    const source = createCtlFactorySource(transport);
    expect(await source.show()).toEqual({ role: "user", digest: "d9", version: 3, currentVersion: 4, added: ["notify.list"], dropped: [] });
    await source.dismiss("d9");
    expect(calls.find((c) => c.op === "policy.factory.dismiss")).toMatchObject({ body: { digest: "d9" }, confirm: "click:policy.factory.dismiss" });
    for (state of ["dismissed", "adopted"]) expect(await source.show()).toBeNull();
  });
});

describe("系统信息的 CTL 实现", () => {
  it("读 system.config.show：配置文件设置与链路代次，没有链路时给空表", async () => {
    const wire = {
      daemon: { root: "/srv/airctl", socket: "/run/airctl/daemon.sock", unit_dir: "/etc/systemd/system", ctl_unit: "airctl-ctl.service", ctl_user: "airctl-ctl" },
      ctl: { configured: true, session_ttl_seconds: 43200, read_only: true, link_mode: "tcp", link_listen: "127.0.0.1:7000", oidc_issuer: "", remote_cli_listen: "", remote_cli_session_ttl_seconds: 0 },
      links: null,
    };
    const { transport, calls } = transportWith(() => ({ result: wire }));
    const info = await createCtlSystemSource(transport).show();
    expect(calls.map((c) => c.op)).toEqual(["system.config.show"]);
    expect(info).toMatchObject({ daemon: { unitDir: "/etc/systemd/system", ctlUser: "airctl-ctl" }, ctl: { readOnly: true, linkMode: "tcp", sessionTtl: 43200 }, links: [] });
  });
});

describe("设置的 CTL 实现", () => {
  it("非管理员：system.show 被拒时只用 Public 项；未知键丢弃；写后重取快照并带确认头", async () => {
    const { transport, calls } = transportWith((op) => (op === "setting.system.show" ? { status: 403, error: { message: "denied", code: "AIR-DENIED" } } : op === "setting.show" ? { result: show } : { result: {} }), { "setting.system.set": "hold" });
    const source = createCtlSettingSource(transport);
    const snap = await source.show();
    expect(snap.values).toEqual({ "ui.theme": "glass" });
    expect(snap.policies["ui.confirm_hold_ms"]).toEqual({ lock: undefined, floor: 1500, updatedBy: "admin", updatedAt: 1_765_000_000 });
    expect(snap.systemValues).toEqual({ "plugin.allow_forms": false });
    await source.setSystem("plugin.allow_forms", true).catch(() => undefined);
    expect(calls.find((c) => c.op === "setting.system.set")).toMatchObject({ body: { key: "plugin.allow_forms", value: true }, confirm: "hold:setting.system.set" });
  });
  it("目录：digest 未变时不重发；后端错误转成 SettingRejected", async () => {
    const { transport } = transportWith((op, body) => (op === "setting.catalog" ? { result: body.digest === "d1" ? { digest: "d1", unchanged: true } : { digest: "d1", unchanged: false, items: [], categories: {} } } : { status: 400, error: { message: "bad", code: "AIR-INVALID" } }));
    const source = createCtlSettingSource(transport);
    expect(await source.catalog("d1")).toEqual({ unchanged: true, digest: "d1" });
    expect(await source.catalog()).toMatchObject({ unchanged: false });
    await expect(source.set("ui.theme", "x")).rejects.toBeInstanceOf(SettingRejected);
  });
});

describe("插件的 CTL 实现", () => {
  it("decide 先拒后批，再按列表返回新状态", async () => {
    const plugin = { manifest: { id: "p", version: "2", name: "P", signer: "s", permissions: {} }, state: "enabled", records: [{ item: "inspector", decision: "approved", decided_by: "zhu" }] };
    const { transport, calls } = transportWith((op) => (op === "plugin.list" ? { result: { plugins: [plugin] } } : { result: {} }), { "plugin.permission.approve": "hold", "plugin.permission.deny": "click" });
    const next = await createCtlPluginSource(transport).decide("p", "2", [{ item: "inspector", decision: "approved" }, { item: "sandbox.forms", decision: "denied" }]);
    expect(calls.map((c) => c.op)).toEqual(["plugin.permission.deny", "plugin.permission.approve", "plugin.list"]);
    expect(calls[1]?.confirm).toBe("hold:plugin.permission.approve");
    expect(next.records[0]).toEqual({ item: "inspector", kinds: undefined, decision: "approved", decidedBy: "zhu", decidedAt: undefined });
  });
});

describe("通知的 CTL 实现（后端现有 notify.*）", () => {
  it("count / list / read", async () => {
    const { transport, calls } = transportWith((op) => (op === "notify.count" ? { result: { total: 2, unread: 1 } } : op === "notify.list" ? { result: { notifications: [{ id: 1, topic: "t", severity: "warn", subject: "s", title: "T", body: "", count: 1, last_at: 5, read: false }] } } : { result: { changed: 1 } }));
    const n = createCtlNotificationSource(transport);
    expect(await n.count()).toEqual({ total: 2, unread: 1 });
    expect((await n.list(50))[0]).toMatchObject({ id: 1, lastAt: 5, read: false });
    await n.read([1]);
    expect(calls.at(-1)).toMatchObject({ op: "notify.read", body: { ids: [1] } });
  });
});

describe("权限说明的 CTL 实现（后端现有 policy.explain）", () => {
  it("按契约读 decision 与 trace，可以问别的账号", async () => {
    const { transport, calls } = transportWith(() => ({ result: { subject: "li", op: "service.stop", resource: "", decision: { allow: false, rule: "", reason: "no role grants it", reason_code: "no-role", scope: "", roles: ["role:member`2"], authz_revision: 9 }, trace: ["class service", "no rule"] } }));
    const e = await createCtlFactSource(transport).explain({ op: "service.stop", subject: "li" });
    expect(calls[0]).toMatchObject({ op: "policy.explain", body: { subject: "li", op: "service.stop", resource: "" } });
    expect(e).toEqual({ allow: false, rule: "", reason: "no role grants it", reasonCode: "no-role", roles: ["role:member`2"], trace: ["class service", "no rule"] });
  });
});
