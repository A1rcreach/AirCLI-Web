import { afterEach, describe, expect, it } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { SERVICE_TEST_ADMIN as ADMIN, SERVICE_TEST_EXT_WRITES as EXT_WRITES, SERVICE_TEST_READS as READS, SERVICE_TEST_WRITES as WRITES } from "../../testing/service-fixtures";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestEventStream } from "../../events/testing";
import { renderBackendText } from "../../i18n/backend-text";
import { createTestRuntimesSource, runtimeStatus } from "../runtimes/testing";
import {
  NO_RELOAD,
  candidate,
  containerService,
  createTestServicesSource,
  sampleServiceFleet as fleet,
  service,
  unitRef,
} from "./testing";
import { findToast } from "../../testing/toast";

const setWidth = (w: number) => Object.defineProperty(window, "innerWidth", { configurable: true, value: w });
afterEach(() => setWidth(1024));

describe("服务页", () => {
  it("全宽清单：列表、相位筛选在地址里；收养入口显示候选数", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: fleet(), candidates: [candidate(), candidate({ ref: unitRef("airctl-ctl.service"), blocked: { key: "result.candidate.blocked.own_unit" } })] });
    await renderRoute("/hosts/local/services?phase=failed", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    await screen.findByText("worker");
    expect(screen.queryByText("web")).toBeNull();
    expect(screen.getByRole("button", { name: /失败/, pressed: true })).toBeTruthy();
    expect(await screen.findByRole("button", { name: /收养.*1/ })).toBeTruthy();
  });

  it("最近变化：列表行与详情都按统一的时间格式显示 changed_at，后端没有记录（0）时不显示", async () => {
    setWidth(1440);
    const ago = Math.floor(Date.now() / 1000) - 7200;
    const servicesSource = createTestServicesSource({ services: [service({ name: "web", changedAt: ago }), service({ name: "worker", changedAt: 0 })] });
    const { unmount } = await renderRoute("/hosts/local/services", { servicesSource, accessSource: createTestFactSource({ ops: READS }) });
    await screen.findByText("worker");
    const stamps = Array.from(document.querySelectorAll("time"));
    expect(stamps.map((e) => e.textContent)).toEqual(["2小时前"]);
    expect(stamps[0]?.getAttribute("datetime")).toBe(new Date(ago * 1000).toISOString());
    unmount();
    await renderRoute("/hosts/local/services/web", { servicesSource, accessSource: createTestFactSource({ ops: READS }) });
    const detail = await screen.findByRole("region", { name: "规格" });
    expect(within(detail).getByText("最近变化")).toBeTruthy();
    expect(within(detail).getByText("2小时前")).toBeTruthy();
  });

  it("运行时事件：service.* 事件一到就重读列表与详情", async () => {
    setWidth(1440);
    const eventStream = createTestEventStream();
    const servicesSource = createTestServicesSource({ services: [service({ name: "web", phase: "running" }), service({ name: "worker", phase: "running" })] });
    let lists = 0;
    let shows = 0;
    const counted = { ...servicesSource, list: () => (lists++, servicesSource.list()), show: (n: string) => (shows++, servicesSource.show(n)) };
    const { unmount } = await renderRoute("/hosts/local/services", { servicesSource: counted, eventStream, accessSource: createTestFactSource({ ops: READS }) });
    await screen.findByText("worker");
    expect(eventStream.subscribers).toBeGreaterThan(0);
    const l0 = lists;
    const worker = servicesSource.data.find((s) => s.name === "worker");
    if (!worker) throw new Error("no worker");
    worker.phase = "failed";
    eventStream.emit({ kind: "service.phase_changed", subject: "worker", data: JSON.stringify({ phase: "failed", previous: "running" }) });
    eventStream.emit({ kind: "service.updated", subject: "worker" });
    expect(await screen.findByRole("button", { name: /失败/ })).toBeTruthy();
    expect(lists).toBe(l0 + 1);
    unmount();

    await renderRoute("/hosts/local/services/web", { servicesSource: counted, eventStream, accessSource: createTestFactSource({ ops: READS }) });
    await screen.findByRole("region", { name: "规格" });
    const s0 = shows;
    eventStream.emit({ kind: "service.restarted", subject: "web" });
    await waitFor(() => expect(shows).toBe(s0 + 1));
  });

  it("事件流断线时标题下出现一行不打扰的提示，重连成功后消失并重读一次（断线期间可能漏了事件）", async () => {
    setWidth(1440);
    const eventStream = createTestEventStream("live");
    const servicesSource = createTestServicesSource({ services: [service({ name: "web" })] });
    let lists = 0;
    const counted = { ...servicesSource, list: () => (lists++, servicesSource.list()) };
    await renderRoute("/hosts/local/services", { servicesSource: counted, eventStream, accessSource: createTestFactSource({ ops: READS }) });
    await screen.findByText("web");
    expect(screen.queryByRole("status")).toBeNull();
    const before = lists;
    act(() => eventStream.setStatus("reconnecting"));
    expect((await screen.findByRole("status")).textContent).toContain("实时更新已中断");
    act(() => eventStream.setStatus("live"));
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    await waitFor(() => expect(lists).toBe(before + 1));
  });

  it("窄屏只显示一栏；没有候选权限时收养按钮写原因", async () => {
    await renderRoute("/hosts/local/services", { servicesSource: createTestServicesSource({ services: fleet() }), accessSource: createTestFactSource({ ops: { ...READS, "service.candidates": verdict(false, "read", "none", "no-rule") } }) });
    await screen.findByText("worker");
    expect(screen.queryByRole("region", { name: "服务概况" })).toBeNull();
    expect(screen.getByRole("button", { name: /收养/ }).getAttribute("aria-disabled")).toBe("true");
  });

  it("操作按钮：运行态主控胶囊只露重启与停止；次级操作收进更多菜单；确认后执行并切到停止态主控", async () => {
    const servicesSource = createTestServicesSource({ services: fleet() });
    await renderRoute("/hosts/local/services/web", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const actions = await screen.findByRole("group", { name: "服务操作" });
    // 运行态主控胶囊：仅露出重启、停止，不把“启动”灰着占坑
    expect(within(actions).queryByRole("button", { name: /^启动/ })).toBeNull();
    expect(within(actions).getByRole("button", { name: "重启" })).toBeTruthy();
    await userEvent.click(within(actions).getByRole("button", { name: "更多操作" }));
    expect(screen.queryByRole("menuitem", { name: /^开机启动/ })).toBeNull();
    expect(screen.getByRole("menuitem", { name: /^取消开机启动/ })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(actions).getByRole("button", { name: "停止" }));
    expect(servicesSource.calls).toEqual([]);
    expect(screen.getByText("停止 web？依赖它的服务可能受影响。")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(["stop web"]));
    expect(await findToast("已停止 web")).toBeTruthy();
    await waitFor(() => expect(within(actions).getByRole("button", { name: /^启动/ })).toBeTruthy());
  });

  it("权限按资源裁决：能力允许但角色不覆盖这个服务时写权限原因", async () => {
    const access = createTestFactSource({ ops: { ...READS, ...WRITES, "service.restart@web": verdict(false, "write", "none", "no-rule") } });
    await renderRoute("/hosts/local/services/web", { servicesSource: createTestServicesSource({ services: fleet() }), accessSource: access });
    const actions = await screen.findByRole("group", { name: "服务操作" });
    await waitFor(() => expect(within(actions).getByRole("button", { name: /重启/ }).getAttribute("aria-disabled")).toBe("true"));
    expect(within(actions).getByRole("button", { name: "停止" }).getAttribute("aria-disabled")).toBeNull();
    expect(access.checks.flat().some((n) => n.op === "service.restart" && n.resource === "web")).toBe(true);
  });

  it("问不到运行时：没有能力描述符，全部操作不可用，写明原因", async () => {
    const lost = service({ name: "web", phase: "unknown", reason: { key: "err.detail.service.host_agent_unreachable" }, capabilities: null, systemd: null });
    await renderRoute("/hosts/local/services/web", { servicesSource: createTestServicesSource({ services: [lost] }), accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    expect(await screen.findByText(/现在问不到运行时/)).toBeTruthy();
    const capsule = screen.getByTestId("service-primary-capsule");
    for (const b of within(capsule).getAllByRole("button")) expect(b.getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: "更多操作" }));
    for (const item of screen.getAllByRole("menuitem")) expect(item.getAttribute("aria-disabled")).toBe("true");
  });

  it("Unit 面板只给管理员：没有权限写原因，有权限显示 drop-in 原文", async () => {
    const { unmount } = await renderRoute("/hosts/local/services/web/x/systemd.unit", { servicesSource: createTestServicesSource({ services: fleet() }), accessSource: createTestFactSource({ ops: { ...READS, "service.unit": verdict(false, "read", "none", "no-rule") } }) });
    expect(await screen.findByText(renderBackendText("zh-CN", { key: "reason.no-rule" }), { exact: false })).toBeTruthy();
    unmount();
    await renderRoute("/hosts/local/services/web/x/systemd.unit", { servicesSource: createTestServicesSource({ services: fleet(), unitText: "[Service]\nUser=web" }), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    expect(await screen.findByText("[Service]")).toBeTruthy();
    expect(screen.getByText("User")).toBeTruthy();
  });

  it("Docker 未安装：运行时整类不出现（没有运行时筛选）", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: fleet() });
    const runtimesSource = createTestRuntimesSource({ runtimes: { systemd: runtimeStatus("ready"), docker: runtimeStatus("not_installed", { reason: { key: "err.detail.docker.not_installed", args: { socket: "/run/docker.sock", engine: "docker.service", socket_unit: "docker.socket" } } }) } });
    await renderRoute("/hosts/local/services", { servicesSource, runtimesSource, accessSource: createTestFactSource({ ops: READS }) });
    await screen.findByText("web");
    expect(screen.queryByRole("group", { name: "按运行时筛选" })).toBeNull();
  });

  it("Docker 就绪：出现运行时筛选；容器动作能不能点看 capabilities（运行中可停可重启，不能 reload、不改开机自启）", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [service({ name: "web" }), containerService({ name: "grafana-c" })] });
    const runtimesSource = createTestRuntimesSource({ runtimes: { systemd: runtimeStatus("ready"), docker: runtimeStatus("ready", { version: "27.3.1" }) } });
    const { unmount } = await renderRoute("/hosts/local/services", { servicesSource, runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const group = await screen.findByRole("group", { name: "按运行时筛选" });
    await userEvent.click(within(group).getByRole("button", { name: /docker/ }));
    await waitFor(() => expect(screen.queryByRole("link", { name: /^web/ })).toBeNull());
    unmount();

    await renderRoute("/hosts/local/services/grafana-c", { servicesSource, runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const actions = await screen.findByRole("group", { name: "服务操作" });
    const capsule = screen.getByTestId("service-primary-capsule");
    expect(within(capsule).getAllByRole("button").map((b) => b.textContent)).toEqual(["重启", "停止"]);
    await userEvent.click(within(actions).getByRole("button", { name: "更多操作" }));
    const reloadItem = screen.getByRole("menuitem", { name: new RegExp("^重载") });
    expect(reloadItem.getAttribute("aria-disabled")).toBe("true");
    expect(reloadItem.textContent).toContain(renderBackendText("zh-CN", { key: NO_RELOAD }));
    expect(screen.getByRole("menuitem", { name: /^取消开机启动/ }).getAttribute("aria-disabled")).toBeNull();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByText("只观测")).toBeNull();
    expect(screen.getAllByText("grafana/grafana:11.3.0").length).toBeGreaterThan(0);
    await userEvent.click(within(capsule).getByRole("button", { name: "停止" }));
    const confirm = screen.queryByRole("button", { name: "确认" });
    if (confirm) await userEvent.click(confirm);
    await waitFor(() => expect(servicesSource.calls).toEqual(["stop grafana-c"]));
    await waitFor(() => expect(within(screen.getByTestId("service-primary-capsule")).getByRole("button", { name: /^启动/ }).getAttribute("aria-disabled")).toBeNull());
  });

  it("只登记的服务：生命周期按钮完全照后端能力表不可点并写后端原因，日志和资源照常", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [service({ name: "web" }), containerService({ name: "minio", origin: "registered", status: "running" })] });
    await renderRoute("/hosts/local/services/minio", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const actions = await screen.findByRole("group", { name: "服务操作" });
    const capsuleButtons = within(screen.getByTestId("service-primary-capsule")).getAllByRole("button");
    expect(capsuleButtons).toHaveLength(2);
    for (const b of capsuleButtons) {
      expect(b.getAttribute("aria-disabled")).toBe("true");
      expect(document.getElementById(b.getAttribute("aria-describedby") ?? "")?.textContent).toContain("服务 minio 是登记的；AirCreach 从不改动它");
    }
    await userEvent.click(within(actions).getByRole("button", { name: "更多操作" }));
    const menuItems = screen.getAllByRole("menuitem");
    expect(menuItems.length).toBeGreaterThan(5);
    for (const item of menuItems) {
      expect(item.getAttribute("aria-disabled")).toBe("true");
      expect(item.textContent).toContain("服务 minio 是登记的；AirCreach 从不改动它");
    }
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("link", { name: "进程" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "日志" })).toBeTruthy();
    expect(screen.queryByText("只观测")).toBeNull();
    expect(servicesSource.calls).toEqual([]);
  });

  it("运行时停着：管理员可以启动（runtime.start），成功后重新探测", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: fleet() });
    const runtimesSource = createTestRuntimesSource({ runtimes: { systemd: runtimeStatus("ready"), docker: runtimeStatus("stopped", { reason: { key: "err.detail.docker.unit_state", args: { unit: "docker.service", state: "inactive" } } }) } });
    await renderRoute("/hosts/local/services", { servicesSource, runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, "runtime.start": verdict(true, "write", "standard") } }) });
    expect(await screen.findByText("docker.service 当前为 inactive")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "启动 docker" }));
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(runtimesSource.calls).toEqual(["runtime.start docker"]));
    await waitFor(() => expect(screen.queryByText("docker.service 当前为 inactive")).toBeNull());
    expect(screen.queryByRole("button", { name: "启动 docker" })).toBeNull();
  });

  it("Docker 扩展动作：按意图分组收进更多菜单，点击确认后写 service.ext，暂停态主控胶囊自动切出恢复按钮", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [containerService({ name: "grafana-c" })] });
    await renderRoute("/hosts/local/services/grafana-c", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES, ...EXT_WRITES } }) });
    await userEvent.click(await screen.findByRole("button", { name: "更多操作" }));
    expect(screen.getByText("运行控制")).toBeTruthy();
    expect(screen.getByText("容器与网络")).toBeTruthy();
    expect(screen.getByText("危险操作")).toBeTruthy();
    const unpauseItem = screen.getByRole("menuitem", { name: /^恢复/ });
    expect(unpauseItem.getAttribute("aria-disabled")).toBe("true");
    expect(unpauseItem.textContent).toContain("容器处于 running 时不能这样做");
    await userEvent.click(screen.getByRole("menuitem", { name: "暂停" }));
    expect(await screen.findByText(/暂停 grafana-c？/)).toBeTruthy();
    expect(servicesSource.calls).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(["ext pause grafana-c"]));
    // 暂停后主控胶囊自动切为 [恢复 | 停止]
    await waitFor(() => expect(within(screen.getByTestId("service-primary-capsule")).getByRole("button", { name: "恢复" })).toBeTruthy());
    await userEvent.click(screen.getByRole("button", { name: "更多操作" }));
    const pauseAfter = screen.getByRole("menuitem", { name: /^暂停/ });
    expect(pauseAfter.getAttribute("aria-disabled")).toBe("true");
    expect(pauseAfter.textContent).toContain("容器处于 paused 时不能这样做");
  });

  it("Docker 扩展动作：有参数的先在对话框里填，只带填了的；高危的按权限快照长按；没有权限的不可点并写原因", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [containerService({ name: "grafana-c" })] });
    const ops = { ...READS, ...WRITES, ...EXT_WRITES, "service.ext.docker.remove": verdict(false, "write", "none", "no-rule") };
    await renderRoute("/hosts/local/services/grafana-c", { servicesSource, accessSource: createTestFactSource({ ops }) });
    await userEvent.click(await screen.findByRole("button", { name: "更多操作" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "发信号终止" }));
    const dialog = await screen.findByRole("dialog", { name: "发信号终止 grafana-c" });
    // 信号是 enum：选项和默认值来自契约的参数声明
    const signal = within(dialog).getByRole("combobox", { name: "信号" });
    expect(signal.textContent).toBe("KILL");
    await userEvent.click(signal);
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual(["KILL", "TERM", "INT", "HUP", "QUIT", "USR1", "USR2"]);
    await userEvent.click(screen.getByRole("option", { name: "TERM" }));
    expect(servicesSource.calls).toEqual([]);
    await userEvent.click(within(dialog).getByRole("button", { name: "发信号终止" }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(['ext kill grafana-c {"signal":"TERM"}']));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "发信号终止 grafana-c" })).toBeNull());
    await userEvent.click(screen.getByRole("button", { name: "更多操作" }));
    const remove = screen.getByRole("menuitem", { name: /^删除容器/ });
    expect(remove.getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(screen.getByRole("menuitem", { name: "彻底删除" }));
    const purgeDialog = await screen.findByRole("dialog", { name: "彻底删除 grafana-c" });
    expect(within(purgeDialog).getByRole("switch", { name: "容器在运行也删除" })).toBeTruthy();
    expect(within(purgeDialog).getByRole("button", { name: /^彻底删除/ }).getAttribute("data-phase")).toBe("idle");
    expect(servicesSource.calls).toHaveLength(1);
  });

  it("运行时面板：标签按 capabilities.panels 出现，表格与日志各按种类渲染；systemd 服务没有", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [service({ name: "web" }), containerService({ name: "grafana-c" })] });
    const accessSource = createTestFactSource({ ops: { ...READS, ...WRITES, ...EXT_WRITES } });
    await renderRoute("/hosts/local/services/grafana-c/x/docker.top", { servicesSource, accessSource });
    const table = await screen.findByRole("table");
    expect(within(table).getByText("grafana server")).toBeTruthy();
    expect(within(table).getByRole("columnheader", { name: "COMMAND" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "日志导出" })).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: "日志导出" }));
    expect(await screen.findByText(/level=warn msg=slow/)).toBeTruthy();
    expect(servicesSource.calls).toContain("panel docker.logs grafana-c");
  });

  it("运行时面板：systemd 服务没有扩展动作和声明的面板", async () => {
    setWidth(1440);
    await renderRoute("/hosts/local/services/web", { servicesSource: createTestServicesSource({ services: [service({ name: "web" })] }), accessSource: createTestFactSource({ ops: { ...READS, ...WRITES, ...EXT_WRITES } }) });
    await screen.findByRole("group", { name: "服务操作" });
    expect(screen.queryByRole("group", { name: "容器操作" })).toBeNull();
    expect(screen.queryByRole("link", { name: "进程" })).toBeNull();
  });
});

describe("服务列表加载骨架屏", () => {
  it("服务列表首次 pending 时渲染 ServiceCardGridSkeleton", async () => {
    const pendingServices = createTestServicesSource({ services: [] });
    pendingServices.list = () => new Promise(() => {});
    const { container } = await renderRoute("/hosts/local/services", {
      accessSource: createTestFactSource({ ops: READS }),
      servicesSource: pendingServices,
    });
    await waitFor(() => expect(container.querySelector("[data-skeleton-variant='service-grid']")).not.toBeNull());
    expect(container.querySelector("[data-loading-primitive='brand']")).toBeNull();
  });
});
