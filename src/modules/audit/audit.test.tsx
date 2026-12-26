import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestSettingSource } from "../../settings/testing";
import { entryOf } from "../../components/composite/entry";
import { pickColumns } from "../../components/composite/columns";
import { auditKey, chainLinks, execResult, pairRequests, parseAuditKey, requestResult } from "./model";
import { auditQuery } from "./query";
import { parseAuditSearch } from "./search";
import { createTestAuditSource, decision, execRecord } from "./testing";

function sample() {
  const a = decision({ requestId: "ra", op: "service.restart", account: "zhu", via: "web", hash: "h1" });
  const a2 = decision({ requestId: "ra", phase: "result", op: "service.restart", outcome: "ok", execSeq: 7, prevHash: "h1", hash: "h2" });
  const b = decision({ requestId: "rb", op: "identity.account.delete", account: "li", via: "remote-cli", decision: "deny", reasonCode: "no-role", detail: "no role grants it", prevHash: "h2", hash: "h3" });
  const c = decision({ requestId: "rc", op: "access.role.edit", account: "zhu", via: "web:plugin:grafana", prevHash: "WRONG", hash: "h4" });
  return [a, a2, b, c];
}

/** n 个互不相干的请求（只有意图），用来撑出多页 */
function many(n: number) {
  return Array.from({ length: n }, (_, i) => decision({ requestId: "m" + i, op: "cert.list", account: i % 2 ? "li" : "zhu" }));
}

describe("审计模型", () => {
  it("按 request_id 配对，新的在前；结果分类", () => {
    const rows = pairRequests(sample());
    expect(rows.map((r) => r.key)).toEqual(["rc", "rb", "ra"]);
    expect(rows.map(requestResult)).toEqual(["pending", "denied", "ok"]);
    expect(rows[2]?.result?.execSeq).toBe(7);
  });
  it("只读到结果、或意图是无效请求时也能分类", () => {
    const onlyResult = pairRequests([decision({ requestId: "x", phase: "result", outcome: "error", code: "AIR-CONFLICT" })]);
    expect(onlyResult.map(requestResult)).toEqual(["failed"]);
    expect(pairRequests([decision({ requestId: "y", decision: "invalid" })]).map(requestResult)).toEqual(["failed"]);
    expect(pairRequests([decision({ requestId: "z", phase: "result", outcome: "dry-run" })]).map(requestResult)).toEqual(["dry-run"]);
  });
  it("执行审计一条的结果", () => {
    expect([execRecord({ decision: "deny" }), execRecord({ outcome: "ok" }), execRecord({ outcome: "error" }), execRecord({ outcome: "" })].map(execResult)).toEqual(["denied", "ok", "failed", "pending"]);
  });
  it("入口分类", () => {
    expect(["web", "web:plugin:x", "cli", "remote-cli", "oidc", "system", "", "weird"].map(entryOf)).toEqual(["web", "plugin", "cli", "remote-cli", "oidc", "system", "system", "other"]);
  });
  it("读到的记录里相邻检查标出断点", () => {
    const links = chainLinks(sample());
    expect([...links.values()]).toEqual(["edge", "linked", "linked", "broken"]);
  });
  it("选中键带层，能还原；非法键得 null", () => {
    expect(parseAuditKey(auditKey("exec", 12))).toEqual({ layer: "exec", seq: 12 });
    expect(parseAuditKey(auditKey("authz", 3))).toEqual({ layer: "authz", seq: 3 });
    expect([null, "", "exec", "exec:x", "other:1"].map(parseAuditKey)).toEqual([null, null, null, null, null]);
  });
  it("列配置：按配置的顺序挑列，认不得的取值略过，一列都没有时给全部", () => {
    const cols = ["time", "op", "result"].map((key) => ({ key, header: key, cell: () => null }));
    expect(pickColumns(["result", "target", "time"], cols).map((c) => c.key)).toEqual(["result", "time"]);
    expect(pickColumns(["target"], cols).map((c) => c.key)).toEqual(["time", "op", "result"]);
  });
});

describe("审计查询", () => {
  it("搜索参数：非法值丢弃；对象、入口、请求 ID 原样保留，不认搜索词", () => {
    expect(parseAuditSearch({ layer: "exec", limit: "200", entry: "cli", q: "x", request: " r1 ", target: "service:web", result: "nope", range: "7d", from: "2026-12-01", to: "12/31", account: " zhu " })).toEqual({ layer: "exec", limit: 200, range: "7d", from: "2026-12-01", account: "zhu", entry: "cli", request: "r1", target: "service:web" });
    expect(parseAuditSearch({ limit: "2000", result: "pending" })).toEqual({});
  });
  it("条件映射到服务端查询：结果换成 decision / outcome 的取值，没写范围用默认范围", () => {
    const base = { now: 1_800_000_000, defaultRange: "24h" as const, zone: "UTC" as const };
    expect(auditQuery({}, base)).toEqual({ limit: 100, since: 1_800_000_000 - 86400 });
    expect(auditQuery({ range: "7d", account: "zhu", op: "service.", result: "denied", limit: 500 }, base)).toEqual({ limit: 500, since: 1_800_000_000 - 7 * 86400, account: "zhu", op: "service.", outcome: "deny" });
    expect(auditQuery({ range: "all", result: "failed" }, base)).toEqual({ limit: 100, outcome: "error" });
    expect(auditQuery({ result: "dry-run" }, base).outcome).toBe("dry-run");
    expect(auditQuery({ range: "all", target: "service:web", entry: "web", request: "r9" }, base)).toEqual({ limit: 100, target: "service:web", via: "web", requestId: "r9" });
  });
  it("起止日期优先于范围；to 含当天；按配置的时区取一天的边界", () => {
    const search = { range: "1h" as const, from: "2026-12-01", to: "2026-12-02" };
    const utc = auditQuery(search, { now: 0, defaultRange: "24h", zone: "UTC" });
    expect(utc).toEqual({ limit: 100, since: Date.UTC(2026, 11, 1) / 1000, until: Date.UTC(2026, 11, 3) / 1000 });
    const local = auditQuery(search, { now: 0, defaultRange: "24h", zone: "local" });
    expect(local.since).toBe(new Date("2026-12-01T00:00:00").getTime() / 1000);
    expect(auditQuery({ to: "2026-12-02" }, { now: 0, defaultRange: "24h", zone: "UTC" })).toEqual({ limit: 100, until: Date.UTC(2026, 11, 3) / 1000 });
  });
});

const pretty = (json: string) => JSON.stringify(JSON.parse(json), null, 2);
describe("审计页", () => {
  it("过滤条件交给服务端：列出请求，哈希链状态来自服务端校验", async () => {
    const auditSource = createTestAuditSource({ authz: sample(), chain: { records: 4, ok: false, badSeq: 4, head: "h4" } });
    await renderRoute("/governance/audit?account=zhu&range=all", { auditSource });
    const table = await screen.findByRole("table", { name: "授权审计" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(3));
    expect(within(table).getByText("service.restart")).toBeTruthy();
    expect(within(table).queryByText("identity.account.delete")).toBeNull();
    expect(await screen.findByText(/哈希链在第 \d+ 条断开/)).toBeTruthy();
    expect(auditSource.queries).toEqual([{ layer: "authz", query: { account: "zhu", limit: 100 }, cursor: null }]);
  });

  it("没写范围时用配置项 audit.default_range", async () => {
    const auditSource = createTestAuditSource({ authz: sample() });
    const before = Math.floor(Date.now() / 1000);
    await renderRoute("/governance/audit", { auditSource, settingSource: createTestSettingSource({ values: { "audit.default_range": "7d" } }) });
    await waitFor(() => expect(auditSource.queries.length).toBeGreaterThan(0));
    const q = auditSource.queries.at(-1)?.query;
    expect(q?.since).toBeGreaterThanOrEqual(before - 7 * 86400);
    expect(q?.since).toBeLessThanOrEqual(Math.floor(Date.now() / 1000) - 7 * 86400);
  });

  it("结果过滤变成服务端的 outcome：拒绝 → deny", async () => {
    const auditSource = createTestAuditSource({ authz: sample() });
    await renderRoute("/governance/audit?result=denied&range=all", { auditSource });
    const table = await screen.findByRole("table", { name: "授权审计" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(2));
    expect(within(table).getByText("identity.account.delete")).toBeTruthy();
    expect(auditSource.queries[0]?.query.outcome).toBe("deny");
  });

  it("加载更多：按游标读下一页，条件不变", async () => {
    const auditSource = createTestAuditSource({ authz: many(130) });
    await renderRoute("/governance/audit?range=all&op=cert.list", { auditSource });
    const table = await screen.findByRole("table", { name: "授权审计" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(101));
    await userEvent.click(screen.getByRole("button", { name: "加载更多" }));
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(131));
    expect(auditSource.queries).toHaveLength(2);
    expect(auditSource.queries[1]?.cursor).not.toBeNull();
    expect(auditSource.queries[1]?.query).toEqual(auditSource.queries[0]?.query);
    expect(await screen.findByText("已经到头了")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "加载更多" })).toBeNull();
  });

  it("文本过滤按回车提交一次，换条件从第一页重读", async () => {
    const auditSource = createTestAuditSource({ authz: sample() });
    await renderRoute("/governance/audit?range=all", { auditSource });
    const table = await screen.findByRole("table", { name: "授权审计" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(4));
    await userEvent.type(screen.getByLabelText("操作"), "service.");
    expect(auditSource.queries).toHaveLength(1);
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(2));
    expect(auditSource.queries.at(-1)).toEqual({ layer: "authz", query: { op: "service.", limit: 100 }, cursor: null });
    await userEvent.click(screen.getByRole("button", { name: "清除过滤" }));
    // 清除后回到默认范围（最近 24 小时）：样例记录都是很早以前的，所以这里看的是发出去的查询，不是行数
    await waitFor(() => expect(auditSource.queries.at(-1)?.query.op).toBeUndefined());
    expect(auditSource.queries.at(-1)?.query.since).toBeDefined();
  });

  it("列按配置项 audit.columns 的选择和顺序显示，对象列是记录的 kind:name，无对象写破折号", async () => {
    const auditSource = createTestAuditSource({ authz: [decision({ requestId: "t1", op: "service.restart", target: "service:web" }), decision({ requestId: "t2", op: "system.health" })] });
    await renderRoute("/governance/audit?range=all", { auditSource, settingSource: createTestSettingSource({ values: { "audit.columns": ["result", "target", "op"] } }) });
    const table = await screen.findByRole("table", { name: "授权审计" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(3));
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["结果", "对象", "操作"]);
    expect(within(table).getByText("service:web")).toBeTruthy();
    expect(within(table).getByText("—")).toBeTruthy();
  });

  it("对象、入口、请求 ID 过滤交给服务端：web 也含插件，换条件从第一页重读", async () => {
    const authz = [
      decision({ requestId: "a", op: "service.restart", target: "service:web", via: "web" }),
      decision({ requestId: "b", op: "service.restart", target: "service:web", via: "web:plugin:grafana" }),
      decision({ requestId: "c", op: "service.restart", target: "service:db", via: "cli" }),
    ];
    const auditSource = createTestAuditSource({ authz });
    await renderRoute("/governance/audit?range=all&target=service:web&entry=web", { auditSource });
    const table = await screen.findByRole("table", { name: "授权审计" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(3));
    expect(auditSource.queries[0]?.query).toEqual({ limit: 100, target: "service:web", via: "web" });
    expect((screen.getByLabelText("对象") as HTMLInputElement).value).toBe("service:web");
    await userEvent.type(screen.getByLabelText("请求 ID"), "b{Enter}");
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(2));
    expect(auditSource.queries.at(-1)).toEqual({ layer: "authz", query: { limit: 100, target: "service:web", via: "web", requestId: "b" }, cursor: null });
  });

  it("执行审计带对象、入口和代办账号；详情显示它们", async () => {
    const rec = execRecord({ op: "plan.apply", target: "service:web", via: "web", delegate: "airctl-ctl", opId: "op-7" });
    const auditSource = createTestAuditSource({ exec: [rec] });
    await renderRoute("/governance/audit/exec/" + rec.seq + "?layer=exec&range=all", { auditSource });
    const panel = await screen.findByRole("dialog");
    expect(await within(panel).findByText("service:web")).toBeTruthy();
    expect(within(panel).getByText("airctl-ctl")).toBeTruthy();
    const table = await screen.findByRole("table", { name: "执行审计" });
    expect(within(table).getByText("service:web")).toBeTruthy();
    expect(within(table).getByText("网页")).toBeTruthy();
  });

  it("系统主体写成友好的名字：Docker 自动发现登记的服务记在 system:discovery 名下", async () => {
    const rec = execRecord({ op: "service.register", account: "system:discovery", target: "service:shop", via: "cli", reasonCode: "auto-discover" });
    const other = execRecord({ seq: 2, op: "cert.renew", account: "system:nightly", target: "", via: "cli" });
    const auditSource = createTestAuditSource({ exec: [rec, other] });
    await renderRoute("/governance/audit/exec/" + rec.seq + "?layer=exec&range=all", { auditSource });
    const table = await screen.findByRole("table", { name: "执行审计" });
    expect(within(table).getByText("Docker 自动发现")).toBeTruthy();
    expect(within(table).getByText("系统任务")).toBeTruthy();
    const panel = await screen.findByRole("dialog");
    expect(await within(panel).findByText("Docker 自动发现")).toBeTruthy();
    expect(within(panel).getByTitle("system:discovery")).toBeTruthy();
  });

  it("敏感请求详情展示投影正文，不提供查看入口", async () => {
    const body = JSON.stringify({ op: "identity.login", params: { account: "alice" } });
    const record = decision({ op: "identity.login", requestId: "login-1", account: "", body });
    const auditSource = createTestAuditSource({ authz: [record] });
    await renderRoute("/governance/audit/authz/" + record.seq + "?range=all", { auditSource });
    const panel = await screen.findByRole("dialog");
    expect(await within(panel).findByText("敏感字段不会写入审计，因此不能从此处查看。")).toBeTruthy();
    expect(within(panel).getByText((_, el) => el?.tagName === "PRE" && el.textContent === pretty(body))).toBeTruthy();
    expect(within(panel).getByText("alice", { exact: false })).toBeTruthy();
    expect(within(panel).queryByText("hunter2")).toBeNull();
    expect(within(panel).queryByRole("button", { name: "临时查看" })).toBeNull();
  });

  it("执行审计的结果记录：已保存的请求取同一请求意图记录的投影，不取结果上的执行结果", async () => {
    const projection = JSON.stringify({ op: "plan.apply", params: { key: "k-1", kind: "service" } });
    const status = JSON.stringify({ state: "applied", plan_id: "p-1" });
    const intent = execRecord({ op: "plan.apply", requestId: "plan-1", phase: "intent", body: projection });
    const result = execRecord({ op: "plan.apply", requestId: "plan-1", phase: "result", body: status });
    const auditSource = createTestAuditSource({ exec: [intent, result] });
    await renderRoute("/governance/audit/exec/" + result.seq + "?layer=exec&range=all", { auditSource });
    const panel = await screen.findByRole("dialog");
    expect(await within(panel).findByText((_, el) => el?.tagName === "PRE" && el.textContent === pretty(projection))).toBeTruthy();
    expect(within(panel).queryByText(status)).toBeNull();
  });

  it("执行审计的结果记录：意图不在已读记录里时不把结果的 body 当成请求显示", async () => {
    const status = JSON.stringify({ state: "applied", plan_id: "p-2" });
    const result = execRecord({ op: "plan.apply", requestId: "plan-2", phase: "result", body: status });
    const auditSource = createTestAuditSource({ exec: [result] });
    await renderRoute("/governance/audit/exec/" + result.seq + "?layer=exec&range=all", { auditSource });
    const panel = await screen.findByRole("dialog");
    expect(await within(panel).findByText("敏感字段不会写入审计，因此不能从此处查看。")).toBeTruthy();
    expect(within(panel).queryByText(status)).toBeNull();
  });

  it("授权审计的结果记录：已保存的请求取配对意图的投影", async () => {
    const projection = JSON.stringify({ op: "identity.login", params: { account: "alice" } });
    const intent = decision({ op: "identity.login", requestId: "login-2", body: projection });
    const result = decision({ op: "identity.login", requestId: "login-2", phase: "result", outcome: "ok", body: "" });
    const auditSource = createTestAuditSource({ authz: [intent, result] });
    await renderRoute("/governance/audit/authz/" + result.seq + "?range=all", { auditSource });
    const panel = await screen.findByRole("dialog");
    expect(await within(panel).findByText((_, el) => el?.tagName === "PRE" && el.textContent === pretty(projection))).toBeTruthy();
  });

  it("点一行进详情面板：配对的两段、执行审计链接、按现在的规则重新判定", async () => {
    const records = sample();
    const auditSource = createTestAuditSource({ authz: records });
    await renderRoute("/governance/audit?range=all", { auditSource });
    await userEvent.click(await screen.findByText("service.restart"));
    const panel = await screen.findByRole("dialog");
    expect(await within(panel).findByText("意图")).toBeTruthy();
    expect(within(panel).getByText("执行审计 #7")).toBeTruthy();
    expect(within(panel).getByText("上一条没有读到")).toBeTruthy();
    await userEvent.click(within(panel).getByRole("button", { name: "按现在的规则重新判定" }));
    expect(await within(panel).findByText("服务端说明")).toBeTruthy();
  });

  it("详情打开一条还没读到的旧记录：接着翻页直到读到", async () => {
    const records = many(130);
    const auditSource = createTestAuditSource({ authz: records });
    const target = records[3] as (typeof records)[number];
    await renderRoute("/governance/audit/authz/" + target.seq + "?range=all", { auditSource });
    const panel = await screen.findByRole("dialog");
    expect(await within(panel).findByText("cert.list")).toBeTruthy();
    expect(auditSource.queries).toHaveLength(2);
  });

  it("执行审计层：翻完也没有的条目给出说明", async () => {
    const auditSource = createTestAuditSource({ exec: [execRecord({ op: "plan.apply", opId: "op-9" })] });
    await renderRoute("/governance/audit/exec/99999?range=all", { auditSource });
    expect(await screen.findByRole("table", { name: "执行审计" })).toBeTruthy();
    expect(await screen.findByText(/当前过滤条件下读到的记录里没有第 99999 条（已读到 1 条）/)).toBeTruthy();
  });
  it("支持 J/K/Enter/Escape 键盘巡检与上一条/下一条切换，且焦点在输入框时不劫持按键", async () => {
    const records = sample();
    const auditSource = createTestAuditSource({ authz: records });
    await renderRoute("/governance/audit?range=all", { auditSource });
    const table = await screen.findByRole("table", { name: "授权审计" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(4));

    // 输入框内按 j 不触发巡检（清空后再失焦，避免 CommitTextField 提交过滤词）
    const opInput = screen.getByLabelText("操作");
    await userEvent.click(opInput);
    await userEvent.keyboard("j");
    expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.clear(opInput);
    opInput.blur();

    await userEvent.keyboard("j");
    await userEvent.keyboard("{Enter}");
    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByText("1 / 3")).toBeTruthy();
    expect(within(drawer).getByText("access.role.edit")).toBeTruthy();

    await userEvent.keyboard("j");
    await waitFor(() => expect(within(screen.getByRole("dialog")).getByText("2 / 3")).toBeTruthy());
    expect(within(screen.getByRole("dialog")).getByText("identity.account.delete")).toBeTruthy();

    await userEvent.keyboard("k");
    await waitFor(() => expect(within(screen.getByRole("dialog")).getByText("1 / 3")).toBeTruthy());

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")?.getAttribute("data-state")).not.toBe("open"), { timeout: 3000 });
  });
});

describe("审计日志表加载骨架屏", () => {
  it("审计记录首次 pending 时渲染 TableSkeleton", async () => {
    const pendingAudit = createTestAuditSource({ authz: [], exec: [] });
    pendingAudit.authz = () => new Promise(() => {});
    const { container } = await renderRoute("/governance/audit", {
      auditSource: pendingAudit,
    });
    await waitFor(() => expect(container.querySelector("[data-skeleton-variant='table']")).not.toBeNull());
    expect(container.querySelector("[data-loading-primitive='brand']")).toBeNull();
  });
});
