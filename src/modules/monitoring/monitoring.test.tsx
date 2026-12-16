import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { filterFindings, modeText, parseMonitorSearch } from "./model";
import { createTestMonitorSource, finding, monitorItem } from "./testing";

const OPS = { "service.discovery.items": verdict(true), "service.monitor.findings": verdict(true), "service.monitor.scan": verdict(true, "write"), "service.monitor.check": verdict(true), "service.monitor.observe": verdict(true), "service.discovery.config.get": verdict(true), "service.discovery.config.set": verdict(true, "write") };

function sample() {
  return createTestMonitorSource({
    findings: [
      finding({ id: 1, kind: "world_writable", subject: "/srv/web/uploads", severity: "warning" }),
      finding({ id: 2, kind: "external_dep", subject: "/opt/shared/lib", severity: "info" }),
      finding({ id: 3, kind: "owner_mismatch", subject: "/srv/api/data", severity: "warning", resolvedAt: 1_765_600_000 }),
    ],
    items: { service: [monitorItem({})], external: [monitorItem({ path: "/srv/stray", service: "", category: "external", mode: 0o777 })] },
    lastScan: { mode: "full", startedAt: 1_765_000_000, finishedAt: 1_765_000_010, complete: false, entries: 340, findings: 3, error: "", maxDepth: 0, maxEntries: 0, budgetMs: 0 },
    check: { service: "web", status: "warning", checks: [{ name: "port 8080", status: "warning", detail: "not listening" }] },
  });
}

describe("发现模型", () => {
  it("地址参数与排序：未解决、警告、最近在前", () => {
    expect(parseMonitorSearch({ view: "items", state: "x", severity: "warning", category: "system", q: " a " })).toEqual({ view: "items", severity: "warning", category: "system", q: "a" });
    const rows = filterFindings([finding({ id: 1, severity: "info" }), finding({ id: 2, resolvedAt: 5 }), finding({ id: 3 })], {});
    expect(rows.map((f) => f.id)).toEqual([3, 1, 2]);
  });
  it("权限位", () => {
    expect(modeText(0o755, true)).toBe("0755 drwxr-xr-x");
    expect(modeText(0o640, false)).toBe("0640 -rw-r-----");
  });
});

describe("发现页", () => {
  it("默认只看未解决的发现；统计与扫描信息", async () => {
    const src = sample();
    await renderRoute("/services/discovery", { monitorSource: src, accessSource: createTestFactSource({ ops: OPS }) });
    const table = await screen.findByRole("table", { name: "发现" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(3));
    expect(within(table).getByText("所有人可写")).toBeTruthy();
    expect(src.calls).toEqual(["findings open"]);
    expect(screen.getByText("扫描不完整")).toBeTruthy();
  });

  it("含已解决；按严重程度过滤", async () => {
    const src = sample();
    await renderRoute("/services/discovery?state=all&severity=warning", { monitorSource: src, accessSource: createTestFactSource({ ops: OPS }) });
    const table = await screen.findByRole("table", { name: "发现" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(3));
    expect(within(table).getByText("/srv/api/data")).toBeTruthy();
    expect(within(table).queryByText("/opt/shared/lib")).toBeNull();
  });

  it("受管条目：分类切换", async () => {
    await renderRoute("/services/discovery?view=items&category=external", { monitorSource: sample(), accessSource: createTestFactSource({ ops: OPS }) });
    const table = await screen.findByRole("table", { name: "受管条目" });
    expect(within(table).getByText("/srv/stray")).toBeTruthy();
    expect(within(table).getByText("0777 drwxrwxrwx")).toBeTruthy();
  });

  it("立即扫描与检查服务", async () => {
    const src = sample();
    await renderRoute("/services/discovery", { monitorSource: src, accessSource: createTestFactSource({ ops: OPS }) });
    await userEvent.click(await screen.findByRole("button", { name: "立即扫描" }));
    await waitFor(() => expect(src.calls).toContain("scan"));
    await userEvent.type(screen.getByLabelText("服务名"), "web");
    await userEvent.click(screen.getByRole("button", { name: "检查" }));
    expect(await screen.findByText("not listening")).toBeTruthy();
    expect(screen.getByText("有警告")).toBeTruthy();
  });
});

describe("额外发现目录", () => {
  it("内容未改动时保存不可点，并说明没有改动", async () => {
    const user = userEvent.setup();
    const src = sample();
    await renderRoute("/services/discovery", { monitorSource: src, accessSource: createTestFactSource({ ops: OPS }) });
    await user.click(await screen.findByRole("button", { name: /额外发现目录/ }));
    expect(await screen.findByText("目录（一行一个）")).toBeTruthy();
    const save = await screen.findByRole("button", { name: /^保存/ });
    expect(save.getAttribute("aria-disabled")).toBe("true");
    expect(document.body.textContent || "").toContain("没有改动");
  });
});

