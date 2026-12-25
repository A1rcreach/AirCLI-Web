import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { SERVICE_TEST_ADMIN as ADMIN, SERVICE_TEST_READS as READS, typedConfirm, confirmTyped } from "../../testing/service-fixtures";
import { createTestFactSource, verdict } from "../../access/testing";
import {
  candidate,
  capabilitiesFor,
  composeService,
  containerRef,
  containerService,
  createTestServicesSource,
  processCandidate,
  sampleServiceFleet as fleet,
  service,
  unitRef,
} from "./testing";

describe("服务收养与自动发现接管", () => {
  it("收养：先预览（dry run），预览前确认不可点；确认后才带着预览摘要正式提交", async () => {
    const servicesSource = createTestServicesSource({ services: fleet(), candidates: [candidate({ ref: unitRef("grafana-server.service") }), candidate({ ref: unitRef("airctl-ctl.service"), blocked: { key: "result.candidate.blocked.own_unit" } })] });
    await renderRoute("/hosts/local/services/adopt", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect((await within(dialog).findByRole("radio", { name: /airctl-ctl.service/ })).getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(within(dialog).getByRole("radio", { name: /grafana-server.service/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "下一步" }));
    await userEvent.click(await within(dialog).findByRole("radio", { name: /grafana/ }));
    expect(servicesSource.calls).toEqual([]);
    await userEvent.click(within(dialog).getByRole("button", { name: "预览" }));
    expect(await within(dialog).findByText("预览摘要")).toBeTruthy();
    expect(servicesSource.calls).toEqual(["preview grafana-server.service -> grafana"]);
    await userEvent.click(within(dialog).getByRole("button", { name: "确认收养" }));
    expect(servicesSource.calls).toHaveLength(1);
    await confirmTyped("grafana");
    await waitFor(() => expect(servicesSource.calls[1]).toBe("adopt grafana-server.service -> grafana p-grafana-grafana-server.service"));
  });

  it("收养：没有已创建、未安装的服务时说明要先创建，并给出网页新建的入口", async () => {
    await renderRoute("/hosts/local/services/adopt?source=unit&ref=nginx.service&step=service", { servicesSource: createTestServicesSource({ services: [service({ name: "web" })], candidates: [candidate()] }), settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    expect(await screen.findByText("没有可以接手的服务")).toBeTruthy();
    expect(screen.getByText(/可以在网页新建一个/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^预览/ }).getAttribute("aria-disabled")).toBe("true");
  });

  it("收养容器：候选按 unit / 容器分组；名字默认取容器名，即时校验；先预览，确认后带摘要提交", async () => {
    const cands = [candidate(), candidate({ source: "container", ref: containerRef("Grafana_OSS"), summary: { key: "result.candidate.summary.container", args: { state: "running", image: "grafana/grafana-oss:11" } } })];
    const servicesSource = createTestServicesSource({ services: fleet(), candidates: cands });
    await renderRoute("/hosts/local/services/adopt", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect(await within(dialog).findByRole("region", { name: "systemd unit" })).toBeTruthy();
    const group = within(dialog).getByRole("region", { name: "Docker 容器" });
    await userEvent.click(within(group).getByRole("radio", { name: /Grafana_OSS/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "下一步" }));
    const name = await within(dialog).findByRole("textbox", { name: "服务名" });
    expect((name as HTMLInputElement).value).toBe("grafana-oss");
    expect(within(dialog).queryByRole("combobox", { name: "服务根" })).toBeNull();
    await userEvent.clear(name);
    await userEvent.type(name, "airctl-x");
    expect(within(dialog).getAllByText(/留给 AirCreach 自己/).length).toBeGreaterThan(0);
    expect(within(dialog).getByRole("button", { name: /^预览/ }).getAttribute("aria-disabled")).toBe("true");
    await userEvent.clear(name);
    await userEvent.type(name, "web");
    expect(within(dialog).getAllByText("这个名字已经有服务在用").length).toBeGreaterThan(0);
    await userEvent.clear(name);
    await userEvent.type(name, "grafana-oss");
    expect(servicesSource.calls).toEqual([]);
    await userEvent.click(within(dialog).getByRole("button", { name: "预览" }));
    expect(await within(dialog).findByText("unless-stopped")).toBeTruthy();
    expect(servicesSource.calls).toEqual(["preview Grafana_OSS -> grafana-oss"]);
    await userEvent.click(within(dialog).getByRole("button", { name: "确认收养" }));
    await confirmTyped("grafana-oss");
    await waitFor(() => expect(servicesSource.calls[1]).toBe("adopt Grafana_OSS -> grafana-oss p-grafana-oss-Grafana_OSS"));
  });

  it("收养进程：进程候选单独一组，显示 PID、命令、用户、年龄；blocked 的禁用并写后端原因", async () => {
    const cands = [candidate(), processCandidate(), processCandidate({ pid: 900, argv: ["python3", "worker.py"], exe: "/usr/bin/python3", user: "app" }, { key: "result.candidate.blocked.managed", args: { manager: "pm2" } })];
    await renderRoute("/hosts/local/services/adopt", { servicesSource: createTestServicesSource({ services: fleet(), candidates: cands }), settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    const group = await within(dialog).findByRole("region", { name: "进程" });
    const ok = within(group).getByRole("radio", { name: /pid 4242/ });
    expect(ok.getAttribute("aria-disabled")).toBeNull();
    expect(ok.textContent).toContain("/usr/bin/node server.js --port 3000");
    expect(ok.textContent).toContain("deploy");
    expect(ok.textContent).toContain("1 天 2 小时");
    expect(ok.textContent).toContain("2 个子进程");
    expect(ok.textContent).toContain("3000");
    expect(ok.textContent).toContain("/user.slice/user-1001.slice/session-12.scope");
    const blocked = within(group).getByRole("radio", { name: /pid 900/ });
    expect(blocked.getAttribute("aria-disabled")).toBe("true");
    expect(blocked.textContent).toContain("由 pm2 管理");
  });

  it("收养进程：命名服务、只按名字勾选环境变量；预览展示计划步骤与后端说明；先预览，确认后带摘要提交", async () => {
    const servicesSource = createTestServicesSource({ services: fleet(), candidates: [processCandidate()] });
    // 点击档（权限快照给什么档就按什么档）：确认问题写明要停掉进程；hold 档由其他收养测试覆盖
    await renderRoute("/hosts/local/services/adopt", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN, "service.adopt": verdict(true, "write", "standard") } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    await userEvent.click(await within(dialog).findByRole("radio", { name: /pid 4242/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "下一步" }));
    const name = await within(dialog).findByRole("textbox", { name: "服务名" });
    expect((name as HTMLInputElement).value).toBe("node");
    expect((within(dialog).getByRole("textbox", { name: "服务根" }) as HTMLInputElement).value).toBe("默认根");
    expect(within(dialog).getByText(/\/aircreach\/services\/api-worker/)).toBeTruthy();
    expect(within(dialog).getByText("带进服务的环境变量（已选 0 / 共 4）")).toBeTruthy();
    await userEvent.clear(name);
    await userEvent.type(name, "api-worker");
    await userEvent.click(within(dialog).getByRole("switch", { name: "NODE_ENV" }));
    await userEvent.click(within(dialog).getByRole("switch", { name: "PORT" }));
    expect(within(dialog).getByText("带进服务的环境变量（已选 2 / 共 4）")).toBeTruthy();
    expect(servicesSource.calls).toEqual([]);
    await userEvent.click(within(dialog).getByRole("button", { name: "预览" }));
    expect(await within(dialog).findByText("计划步骤")).toBeTruthy();
    expect(servicesSource.calls).toEqual(["preview pid 4242 -> api-worker env NODE_ENV,PORT"]);
    const plan = within(dialog).getByRole("region", { name: "计划步骤" });
    expect(within(plan).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "1登记服务 api-worker",
      "2写入 api-worker 的 unit drop-in",
      "3启用 api-worker（开机启动）",
      "4停掉进程 4242 和它的 2 个子进程（先 SIGTERM，10 秒后 SIGKILL）",
      "5启动 api-worker",
    ]);
    expect(within(dialog).getByText("/user.slice/user-1001.slice/session-12.scope")).toBeTruthy();
    expect(dialog.textContent).not.toContain("redacted");
    expect(within(dialog).getByText(/若交接失败/)).toBeTruthy();
    expect(within(dialog).getByText("NODE_ENV, PORT")).toBeTruthy();
    expect(within(dialog).queryByText("AWS_SECRET_ACCESS_KEY")).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: "确认收养" }));
    expect(servicesSource.calls).toHaveLength(1);
    expect(await screen.findByText("停掉进程 4242，并交给 api-worker 重新启动？")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls[1]).toBe("adopt pid 4242 -> api-worker p-api-worker-4242-NODE_ENV+PORT"));
  });

  it("收养进程：名字是已创建、未安装的 managed 服务时交给它，服务目录取自它、不带环境变量", async () => {
    const draft = service({ name: "api-worker", home: "services", installed: false, phase: "unknown", capabilities: capabilitiesFor("stopped") });
    const servicesSource = createTestServicesSource({ services: [...fleet(), draft], candidates: [processCandidate()] });
    await renderRoute("/hosts/local/services/adopt?source=process&ref=4242&step=service&target=api-worker", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect(await within(dialog).findByText(/已创建、未安装的服务，进程会交给它/)).toBeTruthy();
    expect(within(dialog).queryByRole("combobox", { name: "服务根" })).toBeNull();
    expect(within(dialog).queryByRole("switch")).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: "预览" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(["preview pid 4242 -> api-worker"]));
  });

  it("收养进程：名字被别的服务占用时即时提示，不能预览", async () => {
    await renderRoute("/hosts/local/services/adopt?source=process&ref=4242&step=service&target=web", { servicesSource: createTestServicesSource({ services: fleet(), candidates: [processCandidate()] }), settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect((await within(dialog).findAllByText("这个名字已经有服务在用")).length).toBeGreaterThan(0);
    expect(within(dialog).getByRole("button", { name: /^预览/ }).getAttribute("aria-disabled")).toBe("true");
  });

  it("收养容器：同名容器已有 docker 服务时是换绑，名字取它、不选服务目录", async () => {
    const servicesSource = createTestServicesSource({ services: [...fleet(), containerService({ name: "cache", origin: "adopted", ref: containerRef("redis", "old000000000") })], candidates: [candidate({ source: "container", ref: containerRef("redis"), summary: { key: "result.candidate.summary.container", args: { state: "running", image: "redis:7" } } })] });
    await renderRoute("/hosts/local/services/adopt?source=container&ref=redis&step=service", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect(((await within(dialog).findByRole("textbox", { name: "服务名" })) as HTMLInputElement).value).toBe("cache");
    expect(within(dialog).queryByRole("combobox", { name: "服务根" })).toBeNull();
    expect(within(dialog).getByText(/换绑到现在这个容器/)).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "预览" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(["preview redis -> cache"]));
  });

  it("详情：自动发现 · 仅观察，给接管入口；已接管的只标已接管", async () => {
    const servicesSource = createTestServicesSource({ services: [...fleet(), composeService({ project: "shop", auto: true, pinned: false }), containerService({ name: "cache", auto: true, pinned: true })] });
    const { unmount } = await renderRoute("/hosts/local/services/shop", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    expect(await screen.findByText("自动发现 · 仅观察")).toBeTruthy();
    const link = screen.getByRole("link", { name: "接管" });
    expect(link.getAttribute("href")).toContain("/hosts/local/services/adopt");
    expect(link.getAttribute("href")).toContain("source=compose");
    expect(link.getAttribute("href")).toContain("target=shop");
    unmount();
    await renderRoute("/hosts/local/services/cache", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    expect(await screen.findByText("已接管")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "接管" })).toBeNull();
  });

  it("列表：仅观察的服务带自动发现标记；服务目录位置在详情的契约里", async () => {
    const servicesSource = createTestServicesSource({ services: [service({ name: "web", home: "apps", group: "edge" }), composeService({ project: "shop", auto: true, pinned: false })] });
    const { unmount } = await renderRoute("/hosts/local/services", { servicesSource, accessSource: createTestFactSource({ ops: READS }) });
    const row = (await screen.findAllByText("shop"))[0]?.closest("a");
    if (!row) throw new Error("no row");
    expect(within(row).getByText("自动发现")).toBeTruthy();
    const web = screen.getAllByText("web")[0]?.closest("a");
    expect(web && within(web).queryByText("自动发现")).toBeNull();
    unmount();
    await renderRoute("/hosts/local/services/web", { servicesSource, accessSource: createTestFactSource({ ops: READS }) });
    expect((await screen.findAllByText("apps / edge")).length).toBeGreaterThan(0);
  });

  it("收养向导：已认领的 unit 不能选；已认领的容器只能用认领它的名字，自动登记的就是接管", async () => {
    const cache = containerService({ name: "cache", auto: true, pinned: false, ref: containerRef("redis") });
    const servicesSource = createTestServicesSource({
      services: [...fleet(), cache],
      candidates: [candidate({ ref: unitRef("airctl-web.service"), service: "web" }), candidate({ source: "container", ref: containerRef("redis"), summary: { key: "result.candidate.summary.container", args: { state: "running", image: "redis:7" } }, service: "cache", docker: { project: "", image: "redis:7", status: "running", members: [] } })],
    });
    await renderRoute("/hosts/local/services/adopt", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect(await within(dialog).findByText("已归属服务 web")).toBeTruthy();
    expect(within(dialog).getByText("已归属 cache")).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("radio", { name: /redis/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "下一步" }));
    const name = (await within(dialog).findByRole("textbox", { name: "服务名" })) as HTMLInputElement;
    expect(name.value).toBe("cache");
    expect(name.readOnly).toBe(true);
    expect(within(dialog).getByText(/用这个名字收养就是接管/)).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "预览" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(["preview redis -> cache"]));
  });
});
