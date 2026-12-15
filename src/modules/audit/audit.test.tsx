import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { auditKey, chainLinks, entryOf, filterRequests, pairRequests, parseAuditKey, requestResult } from "./model";
import { parseAuditSearch } from "./search";
import { createTestAuditSource, decision, execRecord } from "./testing";

function sample() {
  const a = decision({ requestId: "ra", op: "service.restart", user: "zhu", via: "web", hash: "h1" });
  const a2 = decision({ requestId: "ra", phase: "result", op: "service.restart", outcome: "ok", execSeq: 7, prevHash: "h1", hash: "h2" });
  const b = decision({ requestId: "rb", op: "identity.account.delete", user: "li", via: "cli-remote", decision: "deny", reason: "no role grants it", reasonCode: "no-role", prevHash: "h2", hash: "h3" });
  const c = decision({ requestId: "rc", op: "policy.role.edit", user: "zhu", via: "web:plugin:grafana", prevHash: "WRONG", hash: "h4" });
  return [a, a2, b, c];
}

describe("审计模型", () => {
  it("按 request_id 配对，新的在前；结果分类", () => {
    const rows = pairRequests(sample());
    expect(rows.map((r) => r.key)).toEqual(["rc", "rb", "ra"]);
    expect(rows.map(requestResult)).toEqual(["pending", "denied", "ok"]);
    expect(rows[2]?.result?.execSeq).toBe(7);
  });
  it("入口分类与过滤", () => {
    expect(["web", "web:plugin:x", "cli", "cli-remote", "oidc", "", "weird"].map(entryOf)).toEqual(["web", "plugin", "cli", "cli-remote", "oidc", "system", "other"]);
    const rows = pairRequests(sample());
    expect(filterRequests(rows, { user: "zhu" }).map((r) => r.key)).toEqual(["rc", "ra"]);
    expect(filterRequests(rows, { entry: "plugin" }).map((r) => r.key)).toEqual(["rc"]);
    expect(filterRequests(rows, { result: "denied" }).map((r) => r.key)).toEqual(["rb"]);
    expect(filterRequests(rows, { q: "NO ROLE" }).map((r) => r.key)).toEqual(["rb"]);
    expect(filterRequests(rows, { op: "service." }).map((r) => r.key)).toEqual(["ra"]);
  });
  it("窗口内相邻检查标出断点", () => {
    const rs = sample();
    const links = chainLinks(rs);
    expect([...links.values()]).toEqual(["edge", "linked", "linked", "broken"]);
  });
  it("选中键带层，能还原；非法键得 null", () => {
    expect(parseAuditKey(auditKey("exec", 12))).toEqual({ layer: "exec", seq: 12 });
    expect(parseAuditKey(auditKey("authz", 3))).toEqual({ layer: "authz", seq: 3 });
    expect([null, "", "exec", "exec:x", "other:1"].map(parseAuditKey)).toEqual([null, null, null, null, null]);
  });
  it("搜索参数：非法值丢弃", () => {
    expect(parseAuditSearch({ layer: "exec", limit: "2000", entry: "cli", result: "nope", from: "2026-12-01", to: "12/31", user: " zhu " })).toEqual({ layer: "exec", limit: 2000, entry: "cli", from: "2026-12-01", user: "zhu" });
    expect(parseAuditSearch({ limit: "7" })).toEqual({});
  });
});

describe("审计页", () => {
  it("列出请求、按地址过滤，哈希链状态来自服务端校验", async () => {
    const auditSource = createTestAuditSource({ authz: sample(), chain: { records: 4, ok: false, badSeq: 4, head: "h4", message: "chain broken at seq 4" } });
    await renderRoute("/audit?user=zhu", { auditSource });
    const table = await screen.findByRole("table", { name: "授权审计" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(3));
    expect(within(table).getByText("service.restart")).toBeTruthy();
    expect(within(table).queryByText("identity.account.delete")).toBeNull();
    expect(await screen.findByText(/哈希链在第 \d+ 条断开/)).toBeTruthy();
    expect(auditSource.limits).toEqual([500]);
  });

  it("点一行进详情面板：配对的两段、执行审计链接、按当前策略重新判定", async () => {
    const records = sample();
    const auditSource = createTestAuditSource({ authz: records });
    await renderRoute("/audit", { auditSource });
    await userEvent.click(await screen.findByText("service.restart"));
    const panel = await screen.findByRole("region", { name: "详情" });
    expect(await within(panel).findByText("意图")).toBeTruthy();
    expect(within(panel).getByText("执行审计 #7")).toBeTruthy();
    expect(within(panel).getByText("上一条不在窗口内")).toBeTruthy();
    await userEvent.click(within(panel).getByRole("button", { name: "按当前策略重新判定" }));
    expect(await within(panel).findByText("服务端说明")).toBeTruthy();
  });

  it("执行审计层与窗口外的条目", async () => {
    const auditSource = createTestAuditSource({ exec: [execRecord({ op: "plan.apply", opId: "op-9" })] });
    await renderRoute("/audit/exec/99999", { auditSource });
    expect(await screen.findByRole("table", { name: "执行审计" })).toBeTruthy();
    expect(await screen.findByText(/最近 500 条记录里没有第 99999 条/)).toBeTruthy();
  });
});
