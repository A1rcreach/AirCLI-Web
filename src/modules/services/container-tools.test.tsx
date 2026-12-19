import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSettingSource } from "../../settings/testing";
import { templateSpec, validPort } from "./model";
import { TEMPLATES, containerService, createTestServicesSource } from "./testing";
import type { BackupArchive } from "../../contract/contract";

const READS = Object.fromEntries(["service.list", "service.show", "service.logs", "service.stats", "service.ext.docker.backup.list", "service.ext.docker.image.check", "service.ext.docker.top", "service.ext.docker.logs.export"].map((op) => [op, verdict(true)]));
const ADMIN = { "service.backup": verdict(true, "write", "standard"), "service.restore": verdict(true, "write", "critical"), "service.ext.docker.exec": verdict(true, "write", "critical"), "service.create": verdict(true, "write", "standard") };
const DENY = verdict(false, "write", "critical", "admin-required");
const typed = () => createTestSettingSource({ values: { "ui.confirm_method": "type" } });
const IMAGE = containerService().docker?.image ?? "";
const archive = (p: Partial<BackupArchive> = {}): BackupArchive => ({ archive: "grafana-20261214-030000.tar.gz", size: 41_000_000, created_at: 1_765_681_200, container: "grafana", image: IMAGE, mounts: ["/var/lib/grafana"], ...p });
/** 权限待定时按钮先不可点：等它可点再点 */
async function clickReady(find: () => HTMLElement) {
  await waitFor(() => expect(find().getAttribute("aria-disabled")).toBeNull());
  await userEvent.click(find());
}
const restoreIn = async () => within(await screen.findByRole("list", { name: "备份归档" })).getAllByRole("button", { name: /^恢复/ })[0] as HTMLElement;
const reasonOf = (b: HTMLElement) => document.getElementById(b.getAttribute("aria-describedby") ?? "")?.textContent ?? "";

describe("容器备份与恢复", () => {
  it("立即备份：默认全部挂载点（发空列表），完成后列表多一份最新的", async () => {
    const servicesSource = createTestServicesSource({ services: [containerService()], archives: [archive()] });
    await renderRoute("/hosts/local/services/grafana/x/docker.backup", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    await screen.findByRole("button", { name: /立即备份/ });
    await clickReady(() => screen.getByRole("button", { name: /立即备份/ }));
    const dialog = await screen.findByRole("dialog", { name: /立即备份 grafana/ });
    await userEvent.click(within(dialog).getByRole("button", { name: /开始备份/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(["backup grafana"]));
    const list = await screen.findByRole("list", { name: "备份归档" });
    await waitFor(() => expect(within(list).getAllByRole("listitem")).toHaveLength(2));
  });

  it("恢复：对话框说明是合并、不是回滚，运行中的容器会短暂停止；输入名字确认后恢复", async () => {
    const servicesSource = createTestServicesSource({ services: [containerService()], archives: [archive()] });
    await renderRoute("/hosts/local/services/grafana/x/docker.backup", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }), settingSource: typed() });
    const list = await screen.findByRole("list", { name: "备份归档" });
    await clickReady(() => within(list).getByRole("button", { name: /^恢复/ }));
    const dialog = await screen.findByRole("dialog", { name: "恢复 grafana" });
    expect(dialog.textContent).toContain("这是合并恢复，不是回滚");
    expect(dialog.textContent).toContain("恢复时会先停下它");
    await userEvent.click(within(dialog).getByRole("button", { name: /恢复所选挂载点/ }));
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "grafana{Enter}");
    await waitFor(() => expect(servicesSource.calls).toEqual(["restore grafana grafana-20261214-030000.tar.gz"]));
  });

  it("归档来自别的镜像、或容器是登记的：恢复置灰写原因；非管理员看不到恢复", async () => {
    const other = createTestServicesSource({ services: [containerService()], archives: [archive({ image: "grafana/grafana:10.4.0" })] });
    const view = await renderRoute("/hosts/local/services/grafana/x/docker.backup", { servicesSource: other, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const restore = await restoreIn();
    expect(restore.getAttribute("aria-disabled")).toBe("true");
    await waitFor(() => expect(reasonOf(restore)).toContain("grafana/grafana:10.4.0"));
    view.unmount();
    await renderRoute("/hosts/local/services/grafana/x/docker.backup", { servicesSource: createTestServicesSource({ services: [containerService({ origin: "registered" })], archives: [archive()] }), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const restore2 = await restoreIn();
    await waitFor(() => expect(reasonOf(restore2)).toContain("登记的容器只读"));
  });

  it("非管理员看不到恢复，备份照常", async () => {
    await renderRoute("/hosts/local/services/grafana/x/docker.backup", { servicesSource: createTestServicesSource({ services: [containerService()], archives: [archive()] }), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN, "service.restore": DENY } }) });
    const list = await screen.findByRole("list", { name: "备份归档" });
    expect(screen.getByRole("button", { name: /立即备份/ })).toBeTruthy();
    expect(within(list).queryByRole("button", { name: /^恢复/ })).toBeNull();
  });
});

describe("容器终端", () => {
  it("按住（这里是输入名字）确认后连上：键盘输入进容器，输出画在屏幕上；exit 后会话结束、可重新连接", async () => {
    const servicesSource = createTestServicesSource({ services: [containerService()] });
    await renderRoute("/hosts/local/services/grafana/x/docker.terminal", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }), settingSource: typed() });
    const term = await screen.findByRole("figure", { name: "终端" });
    expect(term.textContent).toContain("未连接");
    await clickReady(() => screen.getByRole("button", { name: /^连接/ }));
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "grafana{Enter}");
    await waitFor(() => expect(term.textContent).toContain("已连接"));
    expect(servicesSource.calls[0]).toMatch(/^terminal grafana \/bin\/sh \d+x\d+$/);
    const keys = within(term).getByRole("textbox", { name: "终端" });
    await userEvent.type(keys, "ls{Enter}");
    await waitFor(() => expect(term.textContent).toContain("sh: ls: not found"));
    expect(servicesSource.calls.slice(1, 4)).toEqual(['input "l"', 'input "s"', 'input "\\r"']);
    await userEvent.type(keys, "exit{Enter}");
    await waitFor(() => expect(term.textContent).toContain("进程已退出（退出码 0）"));
    expect(term.textContent).toContain("已结束");
    expect(within(term).queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("button", { name: /^重新连接/ })).toBeTruthy();
  });

  it("断开：会话结束，屏幕保留；离开页面也会断开", async () => {
    const servicesSource = createTestServicesSource({ services: [containerService()] });
    const view = await renderRoute("/hosts/local/services/grafana/x/docker.terminal", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }), settingSource: typed() });
    await clickReady(() => screen.getByRole("button", { name: /^连接/ }));
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "grafana{Enter}");
    const term = await screen.findByRole("figure", { name: "终端" });
    await waitFor(() => expect(term.textContent).toContain("已连接"));
    await userEvent.click(screen.getByRole("button", { name: /^断开$/ }));
    await waitFor(() => expect(term.textContent).toContain("连接已关闭"));
    expect(servicesSource.calls.at(-1)).toBe("close");
    view.unmount();
  });

  it("容器没在跑：连接置灰，原因来自能力描述符", async () => {
    await renderRoute("/hosts/local/services/grafana/x/docker.terminal", { servicesSource: createTestServicesSource({ services: [containerService({ status: "exited" })] }), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    // 权限到达后按钮换成按住确认的那种：每次重新取
    const connect = () => screen.getByRole("button", { name: /^连接/ });
    await screen.findByRole("button", { name: /^连接/ });
    await waitFor(() => expect(reasonOf(connect())).toContain("the container is not running"));
    expect(connect().getAttribute("aria-disabled")).toBe("true");
  });

  it("非管理员：终端标签整个不出现", async () => {
    const view = await renderRoute("/hosts/local/services/grafana", { servicesSource: createTestServicesSource({ services: [containerService()] }), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const tabs = await screen.findByRole("navigation", { name: "服务详情分区" });
    expect(within(tabs).getByRole("link", { name: "终端" })).toBeTruthy();
    view.unmount();
    await renderRoute("/hosts/local/services/grafana", { servicesSource: createTestServicesSource({ services: [containerService()] }), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN, "service.ext.docker.exec": DENY } }) });
    const tabs2 = await screen.findByRole("navigation", { name: "服务详情分区" });
    expect(within(tabs2).getByRole("link", { name: "备份" })).toBeTruthy();
    expect(within(tabs2).queryByRole("link", { name: "终端" })).toBeNull();
  });
});

describe("镜像更新提示", () => {
  it("手动检查：仓库摘要和本机不同时显示“有更新”", async () => {
    const servicesSource = createTestServicesSource({ services: [containerService()], imageUpdate: true });
    await renderRoute("/hosts/local/services/grafana", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    expect(servicesSource.calls).toEqual([]);
    await screen.findByRole("button", { name: /检查更新/ });
    await clickReady(() => screen.getByRole("button", { name: /检查更新/ }));
    expect(await screen.findByText("有更新")).toBeTruthy();
    expect(servicesSource.calls).toEqual(["image.check grafana"]);
  });
});

describe("模板新建", () => {
  it("模板契约只换名字、主机端口与挂载来源；端口不合格是 null", () => {
    const redis = TEMPLATES.find((t) => t.id === "redis");
    if (!redis) throw new Error("no redis template");
    const spec = templateSpec(redis, { name: "cache", home: "services", group: "", ports: ["6380"], mounts: ["redis-data"] });
    expect(spec?.name).toBe("cache");
    expect(spec?.runtime.docker).toMatchObject({ image: "redis:7", command: ["redis-server", "--appendonly", "yes"], ports: [{ container: 6379, host: 6380, host_ip: "127.0.0.1" }], mounts: [{ source: "redis-data", target: "/data" }] });
    expect(spec?.monitor).toEqual({ paths: [], external_deps: [], collect: { enabled: false, metrics: [] }, alerts: [] });
    expect(spec?.home).toBe("services");
    expect(templateSpec(redis, { name: "cache", home: "", group: "", ports: ["6380"], mounts: ["redis-data"] })?.home).toBeUndefined();
    expect(templateSpec(redis, { name: "cache", home: "services", group: "", ports: ["0"], mounts: ["data"] })).toBeNull();
    expect(templateSpec(redis, { name: "cache", home: "services", group: "", ports: ["6379"], mounts: [" "] })).toBeNull();
    expect([validPort("1"), validPort("65535"), validPort("65536"), validPort("8o")]).toEqual([true, true, false, false]);
  });

  it("新建对话框默认从模板开始：选 Redis、改名字和端口，确认后走同一个 service.create", async () => {
    const servicesSource = createTestServicesSource({ services: [containerService()] });
    await renderRoute("/hosts/local/services/new", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "新建服务" });
    const submit = () => within(dialog).getByRole("button", { name: /^新建服务/ });
    expect(reasonOf(submit())).toContain("先选一个模板");
    await userEvent.click(await within(dialog).findByRole("radio", { name: /Redis 缓存/ }));
    const name = within(dialog).getByRole("textbox", { name: /^服务名/ });
    await userEvent.clear(name);
    await userEvent.type(name, "cache");
    const port = within(dialog).getByRole("textbox", { name: /映射到容器 6379\/tcp/ });
    await userEvent.clear(port);
    await userEvent.type(port, "0");
    expect(reasonOf(submit())).toContain("先把端口和挂载改对");
    await userEvent.clear(port);
    await userEvent.type(port, "6380");
    await userEvent.click(submit());
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(["create cache @services image redis:7 ports 127.0.0.1:6380->6379 mounts data:/data"]));
  });
});
