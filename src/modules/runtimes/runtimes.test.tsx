import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSettingSource } from "../../settings/testing";
import { renderBackendText } from "../../i18n/backend-text";
import { zhCN } from "../../i18n/messages/zh-CN";
import { createTestRuntimesSource, runtimeStatus } from "./testing";

const zh = (key: string) => (zhCN as Record<string, string>)[key] ?? key;
const param = (name: string) => new RegExp("^" + zh("runtimes.ext.param.docker.engine.set." + name));
const READS = Object.fromEntries(["runtime.list", "runtime.ext.docker.df", "runtime.ext.docker.engine.show", "runtime.ext.docker.engine.preview"].map((op) => [op, verdict(true)]));
const WRITES = {
  "runtime.start": verdict(true, "write", "standard"),
  ...Object.fromEntries(["image.pull", "image.tag", "image.prune", "network.create", "volume.create"].map((n) => ["runtime.ext.docker." + n, verdict(true, "write", "standard")])),
  ...Object.fromEntries(["image.remove", "network.remove", "volume.remove", "engine.set"].map((n) => ["runtime.ext.docker." + n, verdict(true, "write", "critical")])),
};
const typed = () => createTestSettingSource({ values: { "ui.confirm_method": "type" } });
const docker = (p: Parameters<typeof runtimeStatus>[1] = {}) => ({ systemd: runtimeStatus("ready", { endpoint: "system bus" }), docker: runtimeStatus("ready", { version: "27.3.1", endpoint: "unix:///var/run/docker.sock", ...p }) });

describe("运行时页", () => {
  it("引擎配置：先预演（逐项改动 + 后端的重启警告），只能应用刚预演过的那一份，应用要输入对象名确认", async () => {
    const runtimesSource = createTestRuntimesSource({ runtimes: docker() });
    await renderRoute("/runtimes/docker", { runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }), settingSource: typed() });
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
    await renderRoute("/runtimes/docker", { runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const engine = await screen.findByRole("region", { name: zh("panel.docker.engine") });
    await userEvent.click(await within(engine).findByRole("switch", { name: param("debug") }));
    await userEvent.click(within(engine).getByRole("button", { name: /预演改动/ }));
    const aside = within(engine).getByRole("complementary", { name: zh("runtimes.engine.changes") });
    expect((await within(aside).findByRole("alert")).textContent).toContain(renderBackendText("zh-CN", { key: "reason.docker.engine_restart_live", args: { unit: "docker.service" } }));
  });

  it("Podman：后端关掉的扩展置灰或不读并写原因（与后端 PodmanRuntimeOff 相同的三项），页上说明哪些功能不提供", async () => {
    const why = "podman has no daemon.json: its engine is configured in containers.conf, which AirCreach does not edit";
    const runtimesSource = createTestRuntimesSource({ runtimes: docker({ flavor: "podman", unsupported: { "engine.show": why, "engine.preview": why, "engine.set": why } }) });
    runtimesSource.engine = async () => {
      throw new Error("engine.show must not be read on Podman");
    };
    await renderRoute("/runtimes/docker", { runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const notice = await screen.findByRole("region", { name: zh("runtimes.podman") });
    expect(notice.textContent).toContain(why);
    const engine = screen.getByRole("region", { name: zh("panel.docker.engine") });
    expect(within(engine).getByText(why)).toBeTruthy();
    expect(within(engine).queryByRole("button", { name: /预演改动/ })).toBeNull();
    expect(screen.getByRole("button", { name: /清理镜像/ })).toBeTruthy();
  });

  it("非管理员：高危的引擎配置、删卷、删镜像整个不出现；普通档的删网络照常出现但写原因", async () => {
    const deny = verdict(false, "write", "critical", "admin-required");
    const ops = { ...READS, ...WRITES, "runtime.ext.docker.engine.show": verdict(false, "read", "none", "admin-required"), "runtime.ext.docker.volume.remove": deny, "runtime.ext.docker.network.remove": deny, "runtime.ext.docker.image.remove": deny, "runtime.ext.docker.engine.set": deny };
    await renderRoute("/runtimes/docker", { runtimesSource: createTestRuntimesSource({ runtimes: docker() }), accessSource: createTestFactSource({ ops }) });
    expect(await screen.findByRole("button", { name: /新建卷/ })).toBeTruthy();
    expect(screen.queryByRole("region", { name: zh("panel.docker.engine") })).toBeNull();
    for (const name of [/删除卷/, /删除镜像/]) expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.getByRole("button", { name: /删除网络/ }).getAttribute("aria-disabled")).toBe("true");
  });

  it("卷的新建：参数按契约填，确认后写运行时扩展", async () => {
    const runtimesSource = createTestRuntimesSource({ runtimes: docker() });
    await renderRoute("/runtimes/docker", { runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    await userEvent.click(await screen.findByRole("button", { name: /新建卷/ }));
    const dialog = await screen.findByRole("dialog", { name: "新建卷" });
    await userEvent.type(within(dialog).getAllByRole("textbox")[0] as HTMLElement, "pgdata");
    await userEvent.click(within(dialog).getByRole("button", { name: /^新建卷/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(runtimesSource.calls.at(-1)).toMatch(/^ext volume\.create \{"volume":"pgdata"/));
  });
});
