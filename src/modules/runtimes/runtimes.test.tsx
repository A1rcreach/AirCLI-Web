import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSettingSource } from "../../settings/testing";
import { renderBackendText } from "../../i18n/backend-text";
import { zhCN } from "../../i18n/messages/zh-CN";
import { createTestRuntimesSource, dockerInventory, runtimeStatus } from "./testing";

const zh = (key: string) => (zhCN as Record<string, string>)[key] ?? key;
const param = (name: string) => new RegExp("^" + zh("runtimes.ext.param.docker.engine.set." + name));
const READS = Object.fromEntries(["runtime.list", "runtime.ext.docker.df", "runtime.ext.docker.engine.show", "runtime.ext.docker.engine.preview", "runtime.docker.inventory"].map((op) => [op, verdict(true)]));
const WRITES = {
  "runtime.start": verdict(true, "write", "standard"),
  ...Object.fromEntries(["image.pull", "image.tag", "image.prune", "network.create", "network.remove", "volume.create"].map((n) => ["runtime.ext.docker." + n, verdict(true, "write", "standard")])),
  ...Object.fromEntries(["image.remove", "volume.remove", "engine.set"].map((n) => ["runtime.ext.docker." + n, verdict(true, "write", "critical")])),
};
const typed = () => createTestSettingSource({ values: { "ui.confirm_method": "type" } });
const docker = (p: Parameters<typeof runtimeStatus>[1] = {}) => ({ systemd: runtimeStatus("ready", { endpoint: "system bus" }), docker: runtimeStatus("ready", { version: "27.3.1", endpoint: "unix:///var/run/docker.sock", ...p }) });

describe("运行时页", () => {
  it("引擎配置：先预演（逐项改动 + 后端的重启警告），只能应用刚预演过的那一份，应用要输入对象名确认", async () => {
    const runtimesSource = createTestRuntimesSource({ runtimes: docker() });
    await renderRoute("/hosts/local/runtimes/docker", { runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }), settingSource: typed() });
    const engine = await screen.findByRole("region", { name: zh("panel.docker.engine") });
    const apply = () => within(engine).getByRole("button", { name: /应用并重启 Docker/ });
    await waitFor(() => expect(apply().getAttribute("aria-disabled")).toBe("true"));
    const size = within(engine).getByRole("textbox", { name: param("log_max_size") });
    await userEvent.clear(size);
    await userEvent.type(size, "50m");
    await userEvent.click(within(engine).getByRole("button", { name: /预演改动/ }));
    const aside = within(engine).getByRole("complementary", { name: zh("runtimes.engine.changes") });
    expect(await within(aside).findByText("50m")).toBeTruthy();
    expect(within(aside).getByRole("alert").textContent).toContain(renderBackendText("zh-CN", { key: "reason.docker.engine_restart", args: { unit: "docker.service" } }));
    expect(runtimesSource.calls).toEqual(['preview {"log_driver":"json-file","log_max_size":"50m","log_max_file":3}']);
    await waitFor(() => expect(apply().getAttribute("aria-disabled")).toBeNull());
    await userEvent.type(size, "0");
    expect(within(aside).getByText(zh("runtimes.engine.stale"))).toBeTruthy();
    expect(apply().getAttribute("aria-disabled")).toBe("true");
    await userEvent.type(size, "{Backspace}");
    await waitFor(() => expect(apply().getAttribute("aria-disabled")).toBeNull());
    await userEvent.click(apply());
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "daemon.json{Enter}");
    await waitFor(() => expect(runtimesSource.calls.at(-1)).toBe('ext engine.set {"log_driver":"json-file","log_max_size":"50m","log_max_file":3}'));
  });

  it("开着 live-restore 时警告换成后端的另一句", async () => {
    const runtimesSource = createTestRuntimesSource({ runtimes: docker() });
    runtimesSource.engineNow = { ...runtimesSource.engineNow, config: { live_restore: true, log_driver: "json-file" } };
    await renderRoute("/hosts/local/runtimes/docker", { runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const engine = await screen.findByRole("region", { name: zh("panel.docker.engine") });
    await userEvent.click(await within(engine).findByRole("switch", { name: param("debug") }));
    await userEvent.click(within(engine).getByRole("button", { name: /预演改动/ }));
    const aside = within(engine).getByRole("complementary", { name: zh("runtimes.engine.changes") });
    expect((await within(aside).findByRole("alert")).textContent).toContain(renderBackendText("zh-CN", { key: "reason.docker.engine_restart_live", args: { unit: "docker.service" } }));
  });

  it("Podman：后端关掉的扩展置灰或不读并写原因（与后端 PodmanRuntimeOff 相同的三项），页上说明哪些功能不提供", async () => {
    const why = { key: "err.detail.docker.podman_no_daemon_json" };
    const runtimesSource = createTestRuntimesSource({ runtimes: docker({ flavor: "podman", unsupported: { "engine.show": why, "engine.preview": why, "engine.set": why } }) });
    runtimesSource.engine = async () => {
      throw new Error("engine.show must not be read on Podman");
    };
    await renderRoute("/hosts/local/runtimes/docker", { runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const notice = await screen.findByRole("region", { name: zh("runtimes.podman") });
    expect(notice.textContent).toContain(renderBackendText("zh-CN", why));
    const engine = screen.getByRole("region", { name: zh("panel.docker.engine") });
    expect(within(engine).getByText(renderBackendText("zh-CN", why))).toBeTruthy();
    expect(within(engine).queryByRole("button", { name: /预演改动/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /镜像 · 更多操作/ }));
    expect(screen.getByRole("menuitem", { name: /清理镜像/ })).toBeTruthy();
  });

  it("非管理员：引擎配置、网络与卷的清单（含删除）、删镜像整个不出现", async () => {
    const deny = verdict(false, "write", "critical", "admin-required");
    const ops = { ...READS, ...WRITES, "runtime.ext.docker.engine.show": verdict(false, "read", "none", "admin-required"), "runtime.docker.inventory": verdict(false, "read", "none", "admin-required"), "runtime.ext.docker.volume.remove": deny, "runtime.ext.docker.network.remove": deny, "runtime.ext.docker.image.remove": deny, "runtime.ext.docker.engine.set": deny };
    await renderRoute("/hosts/local/runtimes/docker", { runtimesSource: createTestRuntimesSource({ runtimes: docker() }), accessSource: createTestFactSource({ ops }) });
    expect(await screen.findByRole("button", { name: /新建卷/ })).toBeTruthy();
    expect(screen.queryByRole("region", { name: zh("panel.docker.engine") })).toBeNull();
    expect(screen.queryByRole("region", { name: zh("runtimes.inventory") })).toBeNull();
    for (const name of [/删除卷/, /删除网络/, /删除镜像/]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("网络与卷的清单：每项带驱动、子网和正在用它的容器；引擎自带的网络不能删", async () => {
    await renderRoute("/hosts/local/runtimes/docker", { runtimesSource: createTestRuntimesSource({ runtimes: docker(), inventory: dockerInventory() }), accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const inventory = await screen.findByRole("region", { name: zh("runtimes.inventory") });
    const networks = await within(inventory).findByRole("region", { name: zh("runtimes.inventory.networks") });
    const volumes = within(inventory).getByRole("region", { name: zh("runtimes.inventory.volumes") });
    expect(within(networks).getAllByRole("listitem")).toHaveLength(3);
    expect(within(networks).getByText("shop-db-1")).toBeTruthy();
    expect(within(networks).getByText("172.17.0.0/16 → 172.17.0.1")).toBeTruthy();
    expect(within(networks).getByText(zh("runtimes.inventory.builtin"))).toBeTruthy();
    expect(within(networks).getByRole("button", { name: "删除网络 bridge" }).getAttribute("aria-disabled")).toBe("true");
    expect(within(networks).getByRole("button", { name: "删除网络 shop_default" }).getAttribute("aria-disabled")).toBeNull();
    expect(within(volumes).getByText("grafana-old")).toBeTruthy();
    expect(within(volumes).getAllByText(zh("runtimes.inventory.unused"))).toHaveLength(1);
  });

  it("删除网络：名字来自清单，不手输；还有容器连着的点名列出、确认置灰；没人用的确认后删掉并刷新清单", async () => {
    const runtimesSource = createTestRuntimesSource({ runtimes: docker(), inventory: dockerInventory() });
    await renderRoute("/hosts/local/runtimes/docker", { runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const networks = await screen.findByRole("region", { name: zh("runtimes.inventory.networks") });
    await userEvent.click(await within(networks).findByRole("button", { name: "删除网络 shop_default" }));
    const busy = await screen.findByRole("dialog", { name: "删除网络 shop_default" });
    expect(within(busy).getByRole("alert").textContent).toContain("shop-db-1、shop-web-1");
    expect(within(busy).getByRole("button", { name: /^删除网络/ }).getAttribute("aria-disabled")).toBe("true");
    expect(within(busy).queryAllByRole("textbox")).toHaveLength(0);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(networks).getByRole("button", { name: "删除网络 scratch-net" }));
    const free = await screen.findByRole("dialog", { name: "删除网络 scratch-net" });
    expect(within(free).queryByRole("alert")).toBeNull();
    expect(within(free).getByText(zh("runtimes.inventory.unknown"))).toBeTruthy();
    await userEvent.click(within(free).getByRole("button", { name: /^删除网络/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(runtimesSource.calls).toEqual(['ext network.remove {"network":"scratch-net"}']));
    await waitFor(() => expect(within(networks).queryByText("scratch-net")).toBeNull());
    expect(within(networks).getAllByRole("listitem")).toHaveLength(2);
  });

  it("删除卷：挂着的卷（含已停止的容器）不让删；没人用的输入卷名确认，连数据一起删", async () => {
    const runtimesSource = createTestRuntimesSource({ runtimes: docker(), inventory: dockerInventory() });
    await renderRoute("/hosts/local/runtimes/docker", { runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }), settingSource: typed() });
    const volumes = await screen.findByRole("region", { name: zh("runtimes.inventory.volumes") });
    await userEvent.click(await within(volumes).findByRole("button", { name: "删除卷 grafana-storage" }));
    const busy = await screen.findByRole("dialog", { name: "删除卷 grafana-storage" });
    expect(within(busy).getByRole("alert").textContent).toContain("grafana、grafana-old");
    expect(within(busy).getByRole("button", { name: /^删除卷/ }).getAttribute("aria-disabled")).toBe("true");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(volumes).getByRole("button", { name: "删除卷 tmp-import" }));
    const free = await screen.findByRole("dialog", { name: "删除卷 tmp-import" });
    expect(within(free).getByText(zh("runtimes.inventory.volumeDesc"))).toBeTruthy();
    await userEvent.click(within(free).getByRole("button", { name: /^删除卷/ }));
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "tmp-import{Enter}");
    await waitFor(() => expect(runtimesSource.calls).toEqual(['ext volume.remove {"volume":"tmp-import"}']));
    await waitFor(() => expect(within(volumes).queryByText("tmp-import")).toBeNull());
  });

  it("Podman 不提供的删除：对应的按钮置灰并写后端给的原因", async () => {
    const why = { key: "err.detail.docker.podman_no_daemon_json" };
    const runtimesSource = createTestRuntimesSource({ runtimes: docker({ flavor: "podman", unsupported: { "network.remove": why } }), inventory: dockerInventory() });
    await renderRoute("/hosts/local/runtimes/docker", { runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const button = await screen.findByRole("button", { name: "删除网络 scratch-net" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.textContent).toContain(renderBackendText("zh-CN", why));
  });

  it("卷的新建：参数按契约填，确认后写运行时扩展", async () => {
    const runtimesSource = createTestRuntimesSource({ runtimes: docker() });
    await renderRoute("/hosts/local/runtimes/docker", { runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    await userEvent.click(await screen.findByRole("button", { name: /新建卷/ }));
    const dialog = await screen.findByRole("dialog", { name: "新建卷" });
    await userEvent.type(within(dialog).getAllByRole("textbox")[0] as HTMLElement, "pgdata");
    await userEvent.click(within(dialog).getByRole("button", { name: /^新建卷/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(runtimesSource.calls.at(-1)).toMatch(/^ext volume\.create \{"volume":"pgdata"/));
  });
});
