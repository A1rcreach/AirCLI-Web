import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestSettingSource } from "../../settings/testing";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestCertSource, siteCert } from "../certificates/testing";
import { draftIssue, draftOf, filterSites, parseHosts, phaseOf, sandboxAbi } from "./model";
import { parseSiteSearch } from "./search";
import { createTestGatewaySource, gatewaySite, gatewayStatus } from "./testing";

const now = () => Math.floor(Date.now() / 1000);

const WRITES = {
  "gateway.status": verdict(true),
  "gateway.site.list": verdict(true),
  "gateway.site.set": verdict(true, "write", "none"),
  "gateway.site.delete": verdict(true, "write", "none"),
  "gateway.history": verdict(true),
  "gateway.show": verdict(true),
  "gateway.preview": verdict(true),
  "gateway.apply": verdict(true, "write", "none"),
  "gateway.rollback": verdict(true, "write", "none"),
};

function sample() {
  return [
    gatewaySite({ name: "web", hosts: ["example.com", "www.example.com"], cert: "web", routes: [{ path: "/", upstream: "console" }, { path: "/grafana", upstream: "127.0.0.1:3000" }] }),
    gatewaySite({ name: "acme-only", hosts: ["new.example.com"], cert: "", routes: [{ path: "/", upstream: "unix:/run/app.sock" }] }),
  ];
}

describe("网关与站点模型", () => {
  it("相位与沙箱解析", () => {
    expect(["starting", "running", "backoff", "stopped", "unit"].map(phaseOf)).toEqual(["starting", "running", "backoff", "stopped", null]);
    expect(["landlock ABI 6", "landlock ABI 3", "", "other"].map(sandboxAbi)).toEqual([6, 3, null, null]);
  });
  it("搜索与过滤", () => {
    expect(parseSiteSearch({ q: " web " })).toEqual({ q: "web" });
    expect(parseSiteSearch({ q: 3 })).toEqual({});
    expect(filterSites(sample(), {}).map((s) => s.name)).toEqual(["acme-only", "web"]);
    expect(filterSites(sample(), { q: "GRAFANA" }).map((s) => s.name)).toEqual(["web"]);
    expect(filterSites(sample(), { q: "app.sock" }).map((s) => s.name)).toEqual(["acme-only"]);
  });
  it("表单即时校验与后端规则一致", () => {
    const ok = { name: "blog", hosts: "Blog.example.com, *.example.org", cert: "", routes: [{ path: "/", upstream: "console" }] };
    expect(parseHosts(ok.hosts)).toEqual(["blog.example.com", "*.example.org"]);
    expect(draftIssue(ok)).toBeNull();
    expect(draftIssue({ ...ok, name: "Bad_Name" })?.issue).toBe("name");
    expect(draftIssue({ ...ok, hosts: "" })?.issue).toBe("hosts");
    expect(draftIssue({ ...ok, hosts: "localhost" })).toEqual({ issue: "host", value: "localhost" });
    expect(draftIssue({ ...ok, routes: [] })?.issue).toBe("routes");
    expect(draftIssue({ ...ok, routes: [{ path: "grafana", upstream: "console" }] })).toEqual({ issue: "path", value: "grafana" });
    expect(draftIssue({ ...ok, routes: [{ path: "/a", upstream: "console" }, { path: "/a", upstream: "console" }] })).toEqual({ issue: "pathTwice", value: "/a" });
    expect(draftIssue({ ...ok, routes: [{ path: "/", upstream: " " }] })?.issue).toBe("upstream");
    expect(draftOf().routes).toEqual([{ path: "/", upstream: "console" }]);
  });
});

describe("网关与站点页", () => {
  it("状态卡显示相位、代次、PID、沙箱；说明升级方式；没有安装、重启、卸载", async () => {
    await renderRoute("/hosts/local/sites", { gatewaySource: createTestGatewaySource({ status: gatewayStatus({ startedAt: now() - 120 }), sites: sample() }) });
    const card = await screen.findByRole("region", { name: "网关进程" });
    expect(within(card).getByText("运行中")).toBeTruthy();
    expect(within(card).getByText("#3")).toBeTruthy();
    expect(within(card).getByText("4242")).toBeTruthy();
    expect(within(card).getByText("Landlock ABI 6")).toBeTruthy();
    expect(within(card).getByText(/前启动/)).toBeTruthy();
    const upgrade = screen.getByRole("region", { name: "升级网关" });
    expect(upgrade.textContent).toMatch(/不需要按钮/);
    expect(upgrade.textContent).toMatch(/零停机/);
    expect(upgrade.textContent).toMatch(/升级成功（提示）/);
    expect(upgrade.textContent).not.toMatch(/只记事件|没有通知/);
    expect(screen.queryByRole("button", { name: /安装|重启|卸载/ })).toBeNull();
    const placed = screen.getByRole("table", { name: "证书落位" });
    expect(within(placed).getByText("/var/lib/airctl/place/web/g2")).toBeTruthy();
  });

  it("退避中：写明下次重试与最近一次退出", async () => {
    const status = gatewayStatus({ phase: "backoff", pid: 0, restarts: 3, retryAt: now() + 30, lastExit: "exit status 1" });
    await renderRoute("/hosts/local/sites", { gatewaySource: createTestGatewaySource({ status }) });
    const card = await screen.findByRole("region", { name: "网关进程" });
    expect(within(card).getByText("等待重试")).toBeTruthy();
    expect(within(card).getByRole("status").textContent).toMatch(/自动重启/);
    expect(within(card).getByText("exit status 1")).toBeTruthy();
    expect(within(card).getByText("3")).toBeTruthy();
  });

  it("沙箱不可用：写明网关不会启动", async () => {
    await renderRoute("/hosts/local/sites", { gatewaySource: createTestGatewaySource({ status: gatewayStatus({ phase: "stopped", pid: 0, sandbox: "" }) }) });
    const card = await screen.findByRole("region", { name: "网关进程" });
    expect(within(card).getByText("不可用")).toBeTruthy();
    expect(within(card).getByText(/网关不会启动/)).toBeTruthy();
  });

  it("旧内核（ABI 3）提示挡不住 TCP bind", async () => {
    await renderRoute("/hosts/local/sites", { gatewaySource: createTestGatewaySource({ status: gatewayStatus({ sandbox: "landlock ABI 3" }) }) });
    const card = await screen.findByRole("region", { name: "网关进程" });
    expect(within(card).getByText(/挡不住 TCP bind/)).toBeTruthy();
  });

  it("控制服务没有配置网关", async () => {
    await renderRoute("/hosts/local/sites", { gatewaySource: createTestGatewaySource({ status: null }) });
    expect((await screen.findByRole("region", { name: "网关进程" })).textContent).toMatch(/没有配置网关/);
    expect(screen.queryByRole("table", { name: "证书落位" })).toBeNull();
  });

  it("站点表按地址过滤；点一行进详情，删除后回到列表", async () => {
    const gatewaySource = createTestGatewaySource({ sites: sample() });
    await renderRoute("/hosts/local/sites", { gatewaySource, accessSource: createTestFactSource({ ops: WRITES }) });
    // 默认呈现拓扑流视图且不重复渲染站点表
    expect(screen.queryByRole("table", { name: "站点列表" })).toBeNull();
    await userEvent.click(await screen.findByRole("button", { name: "站点列表" }));
    const table = await screen.findByRole("table", { name: "站点列表" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(3));
    await userEvent.click(within(table).getByText(/^example\.com, www/));
    const panel = await screen.findByRole("region", { name: "详情" });
    expect(await within(panel).findByText("/grafana")).toBeTruthy();
    expect(within(panel).getByText("console（AirCreach 控制台）")).toBeTruthy();
    expect(within(panel).getByText("127.0.0.1:3000")).toBeTruthy();
    expect(within(panel).getByText("/var/lib/airctl/place/web/g2")).toBeTruthy();
    await userEvent.click(within(panel).getByRole("button", { name: "删除站点" }));
    await waitFor(() => expect(gatewaySource.calls).toContain("delete web"));
    await waitFor(() => expect(screen.queryByRole("region", { name: "详情" })).toBeNull());
    expect(within(await screen.findByRole("table", { name: "站点列表" })).queryByText("web")).toBeNull();
  });

  it("无证书的站点在详情里写明只响应 ACME 验证", async () => {
    await renderRoute("/hosts/local/sites/acme-only", { gatewaySource: createTestGatewaySource({ sites: sample() }) });
    const panel = await screen.findByRole("region", { name: "详情" });
    expect(await within(panel).findByText(/只响应 80 端口上的 ACME 验证/)).toBeTruthy();
    expect(within(panel).getByRole("link", { name: "查看这个站点的审计" }).getAttribute("href")).toBe("/governance/audit?target=site%3Aacme-only");
  });

  it("新建站点：表单不合规时按钮写原因，合规后保存并进详情", async () => {
    const gatewaySource = createTestGatewaySource();
    await renderRoute("/hosts/local/sites", { gatewaySource, accessSource: createTestFactSource({ ops: WRITES }), certSource: createTestCertSource([siteCert({ name: "blog" })]) });
    await userEvent.click(await screen.findByRole("button", { name: "新建站点" }));
    const dialog = await screen.findByRole("dialog");
    const save = within(dialog).getByRole("button", { name: /^保存站点/ });
    expect(save.getAttribute("aria-disabled")).toBe("true");
    expect(save.textContent).toMatch(/站点名只能用小写字母/);
    await userEvent.type(within(dialog).getByLabelText("站点名"), "blog");
    await userEvent.type(within(dialog).getByLabelText("域名"), "blog.example.com");
    await userEvent.clear(within(dialog).getByLabelText("上游 1"));
    await userEvent.type(within(dialog).getByLabelText("上游 1"), "127.0.0.1:8080");
    await userEvent.click(within(dialog).getByRole("button", { name: "保存站点" }));
    await waitFor(() => expect(gatewaySource.calls).toEqual(["set blog"]));
    expect(gatewaySource.sitesNow[0]).toEqual({ name: "blog", hosts: ["blog.example.com"], cert: "", routes: [{ path: "/", upstream: "127.0.0.1:8080" }] });
    const panel = await screen.findByRole("region", { name: "详情" });
    expect(await within(panel).findByText("127.0.0.1:8080")).toBeTruthy();
  });

  it("应用到网关：先经配置预演抽屉核对差量，再带 expect_revision 提交", async () => {
    const gatewaySource = createTestGatewaySource({ sites: sample() });
    await renderRoute("/hosts/local/sites", { gatewaySource, accessSource: createTestFactSource({ ops: WRITES }) });
    await userEvent.click(await screen.findByRole("button", { name: "应用到网关" }));
    const drawer = await screen.findByRole("dialog");
    await within(drawer).findByText(/首次基线/);
    await userEvent.click(within(drawer).getByRole("button", { name: /确认并应用变更/ }));
    await waitFor(() => expect(gatewaySource.calls).toEqual(["apply expect 0"]));
  });

  it("没有写权限：按钮仍在，写明原因", async () => {
    await renderRoute("/hosts/local/sites", { gatewaySource: createTestGatewaySource({ sites: sample() }), accessSource: createTestFactSource({ ops: { "gateway.status": verdict(true), "gateway.site.set": verdict(false, "write", "none", "no-rule"), "gateway.apply": verdict(false, "write", "none", "no-rule") } }) });
    expect((await screen.findByRole("button", { name: /^新建站点/ })).getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole("button", { name: /^应用到网关/ }).getAttribute("aria-disabled")).toBe("true");
  });
});

describe("站点表的列", () => {
  it("按 gateway.columns 的选择和顺序显示", async () => {
    await renderRoute("/hosts/local/sites", { gatewaySource: createTestGatewaySource({ sites: sample() }), settingSource: createTestSettingSource({ values: { "gateway.columns": ["upstream", "name"] } }) });
    await userEvent.click(await screen.findByRole("button", { name: "站点列表" }));
    const table = await screen.findByRole("table", { name: "站点列表" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["上游", "站点"]);
    expect(within(table).getByText("/grafana → 127.0.0.1:3000")).toBeTruthy();
  });
});
describe("网关变更历史", () => {
  it("变更历史一等视图：从时间线回滚至此版本拉起纯预演抽屉", async () => {
    const gwVersion = (revision: number) => ({
      domain: "gateway" as const,
      target: "gateway",
      revision,
      sha256: String(revision).repeat(64).slice(0, 64),
      size: 20,
      source: "apply",
      author: "zhu",
      note: "",
      created_at: 1_766_000_000 + revision * 600,
      text: "example.com {\n  reverse_proxy console\n}\n",
    });
    await renderRoute("/hosts/local/sites", {
      gatewaySource: createTestGatewaySource({ sites: sample(), versions: [gwVersion(1), gwVersion(2)] }),
      accessSource: createTestFactSource({ ops: WRITES }),
    });
    await userEvent.click(await screen.findByRole("button", { name: "变更历史" }));
    const history = await screen.findByRole("region", { name: "变更历史" });
    const rollback = await within(history).findByRole("button", { name: "回滚至此版本" });
    await userEvent.click(rollback);
    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByText(/预演回滚至历史版本/)).toBeTruthy();
    expect(within(drawer).queryByRole("radio", { name: "版本历史" })).toBeNull();
    expect(within(drawer).getAllByRole("button", { name: "重新预演" })).toHaveLength(1);
    // 门禁抽屉打开期间，J 不应驱动底层时间线切换版本
  });

  it("没有 gateway.history 权限时变更历史切换不可用", async () => {
    await renderRoute("/hosts/local/sites", {
      gatewaySource: createTestGatewaySource({ sites: sample() }),
      accessSource: createTestFactSource({ ops: { ...WRITES, "gateway.history": verdict(false, "read", "none", "no-rule") } }),
    });
    const toggle = await screen.findByRole("button", { name: "变更历史" });
    expect(toggle.getAttribute("aria-disabled")).toBe("true");
  });
});
