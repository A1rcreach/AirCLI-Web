import { afterEach, describe, expect, it } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSettingSource } from "../../settings/testing";
import { extensions } from "../../contract/contract";
import { ControlError } from "../../control";
import { createTestEventStream } from "../../events/testing";
import { renderBackendText } from "../../i18n/backend-text";
import { checkParam, extActions, initialParams, paramSourceOp, pickOptions, type ExtParam } from "./ext";
import { parseCommandLine, parsePorts, actionSupport, bootEnabled, candidateMatches, refName, suggestedWorkloadName, commandLine, serviceNameProblem, suggestedName, suggestedProcessName, dockerPort, dockerStarted, cpuPercent, filterServices, isDrifted, logMatcher, parseAdoptSearch, parseLogSearch, parseServiceSearch, ratePerSecond, ringArcs, phaseCounts, isAutoObserved, openCandidates, placementText, takeOverSearch } from "./model";
import type { Service } from "./source";
import { installedRuntimes } from "../runtimes/model";
import { createTestRuntimesSource, runtimeStatus } from "../runtimes/testing";
import { createTestMonitorSource, monitorCatalog, serviceRoot } from "../monitoring/testing";
import { NO_RELOAD, REVISIONS, kubeService, composeRef, composeService, workloadCandidate, workloadOf, capabilitiesFor, candidate, containerRef, containerService, lifecycleRefusal, processCandidate, processInfo, dockerNative, unitRef, createTestServicesSource, sample, service, systemdNative } from "./testing";

const READS = { "service.list": verdict(true), "service.show": verdict(true), "service.logs": verdict(true), "service.stats": verdict(true) };
const WRITES = Object.fromEntries(["start", "stop", "restart", "reload", "enable", "disable"].map((a) => ["service." + a, verdict(true, "write", "standard")]));
const EXT_WRITES = {
  ...Object.fromEntries(["pause", "unpause", "kill", "logs.clear", "remove", "recreate", "network.connect", "network.disconnect"].map((n) => ["service.ext.docker." + n, verdict(true, "write", "standard")])),
  "service.ext.docker.purge": verdict(true, "write", "critical"),
  "service.ext.docker.top": verdict(true),
  "service.ext.docker.logs.export": verdict(true),
  "service.ext.kube.scale": verdict(true, "write", "standard"),
  "service.ext.kube.rollout.undo": verdict(true, "write", "critical"),
  ...Object.fromEntries(["pods", "related", "hpa", "history"].map((n) => ["service.ext.kube." + n, verdict(true)])),
};
/** 收养是 critical 档；测试里用“输入名字”这种等价确认，免去长按计时（输入的是要收养成的服务名） */
const typedConfirm = () => createTestSettingSource({ values: { "ui.confirm_method": "type" } });
async function confirmTyped(name: string) {
  await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), name + "{Enter}");
}
const ADMIN = { "service.candidates": verdict(true), "service.create": verdict(true, "write", "standard"), "service.adopt": verdict(true, "write", "critical"), "service.unit": verdict(true) };

function fleet(): [Service, Service, Service, Service] {
  return [
    service({ name: "web" }),
    service({ name: "worker", phase: "failed", reason: "exited with status 1", systemd: systemdNative({ activeState: "failed", subState: "failed", mainPid: 0, restarts: 3 }) }),
    service({ name: "backup", phase: "stopped", desired: { state: "stopped", enabled: false, policy: "auto" }, systemd: systemdNative({ unitFileState: "disabled", activeState: "inactive", subState: "dead" }) }),
    service({ name: "grafana", phase: "absent", installed: false, systemd: null, capabilities: null, reason: "" }),
  ];
}

const setWidth = (w: number) => Object.defineProperty(window, "innerWidth", { configurable: true, value: w });
afterEach(() => setWidth(1024));

describe("服务模型", () => {
  it("搜索参数：相位只认合法值，去重；运行时原样", () => {
    expect(parseServiceSearch({ q: " web ", phase: ["running", "bogus", "running"], runtime: "systemd" })).toEqual({ q: "web", phase: ["running"], runtime: ["systemd"] });
    expect(parseServiceSearch({ q: 3 })).toEqual({});
    expect(parseAdoptSearch({ source: "unit", ref: "nginx.service", step: "preview", target: "" })).toEqual({ source: "unit", ref: "nginx.service", step: "preview" });
    expect(parseAdoptSearch({ step: "done" })).toEqual({});
    expect(parseLogSearch({ since: "1766000000" })).toEqual({ since: 1766000000 });
    expect(parseLogSearch({ since: "soon" })).toEqual({});
  });
  it("过滤与排序：要处理的在上，搜索 unit 名", () => {
    const all = fleet();
    expect(filterServices(all, {}).map((s) => s.name)).toEqual(["worker", "web", "backup", "grafana"]);
    expect(filterServices(all, { phase: ["stopped", "failed"] }).map((s) => s.name)).toEqual(["worker", "backup"]);
    expect(filterServices(all, { q: "AIRCTL-WEB" }).map((s) => s.name)).toEqual(["web"]);
    expect([...phaseCounts(all).entries()]).toEqual([["running", 1], ["failed", 1], ["stopped", 1], ["absent", 1]]);
  });
  it("开机启动、偏离期望、动作能力都只读后端事实", () => {
    const [web, worker, backup, grafana] = fleet();
    expect([web, backup, grafana].map(bootEnabled)).toEqual([true, false, null]);
    expect([containerService({ docker: dockerNative({ restart: "unless-stopped" }) }), containerService({ docker: dockerNative({ restart: "no" }) })].map(bootEnabled)).toEqual([true, false]);
    expect([web, worker, backup, grafana].map(isDrifted)).toEqual([false, true, false, false]);
    expect(actionSupport(web, "start", "x")).toEqual({ ok: false, reason: "the service is running" });
    expect(actionSupport(web, "stop", "x").ok).toBe(true);
    expect(actionSupport(grafana, "start", "没有能力描述符")).toEqual({ ok: false, reason: "没有能力描述符" });
    expect(capabilitiesFor("running", { canReload: false }).ops.reload?.reason).toMatch(/ExecReload/);
  });
  it("运行时类别按探测结果；容器的端口、启动时间、收养来源", () => {
    expect(installedRuntimes({ docker: runtimeStatus("stopped"), podman: runtimeStatus("not_installed"), systemd: runtimeStatus("ready") })).toEqual(["systemd", "docker"]);
    expect(dockerPort({ containerPort: 3000, proto: "tcp", hostIp: "127.0.0.1", hostPort: 3001 })).toBe("127.0.0.1:3001→3000/tcp");
    expect(dockerPort({ containerPort: 53, proto: "udp", hostIp: "", hostPort: 0 })).toBe("53/udp");
    expect(dockerStarted("0001-01-01T00:00:00Z")).toBeNull();
    expect(dockerStarted("2026-12-15T08:00:00Z")).toBe(1797321600);
    expect(candidateMatches(candidate({ source: "container", ref: containerRef("redis") }), "container", "redis")).toBe(true);
    expect(candidateMatches(candidate(), "container", "nginx.service")).toBe(false);
    expect(serviceNameProblem("grafana-oss")).toBeNull();
    expect(serviceNameProblem("Grafana")).toBe("format");
    expect(serviceNameProblem("-x")).toBe("format");
    expect(serviceNameProblem("a".repeat(64))).toBe("format");
    expect(serviceNameProblem("airctl-web")).toBe("reserved");
    expect(suggestedName(containerRef("Grafana_OSS.1"), [])).toBe("grafana-oss-1");
    expect(suggestedName(containerRef("redis"), [containerService({ name: "cache", ref: containerRef("redis") })])).toBe("cache");
    expect(suggestedName(containerRef("___"), [])).toBe("");
    expect(suggestedName(composeRef("shop"), [containerService({ name: "shop-c", ref: containerRef("shop") }), composeService({ name: "store", project: "shop" })])).toBe("store");
    expect(candidateMatches(processCandidate({ pid: 77 }), "process", "77")).toBe(true);
    expect(commandLine(processInfo())).toBe("/usr/bin/node server.js --port 3000");
    expect(suggestedProcessName(processInfo({ exe: "/opt/My App/bin/Worker_1" }))).toBe("worker-1");
    expect(parseAdoptSearch({ source: "process", ref: 4242, env: ["PORT", "PORT", "NODE_ENV"], step: "service" })).toEqual({ source: "process", ref: "4242", env: ["PORT", "NODE_ENV"], step: "service" });
    expect(lifecycleRefusal({ name: "x", origin: "registered", installed: true })).toContain("registered");
    expect(lifecycleRefusal({ name: "x", origin: "adopted", installed: false })).toBe("");
  });
  it("CPU 与速率按相邻两次采样的差算；计数不可用为 null", () => {
    const a = { sample: sample({ cpuNs: 1e9, ioRead: 1000 }), receivedAt: 10_000 };
    const b = { sample: sample({ cpuNs: 1.5e9, ioRead: 3000 }), receivedAt: 12_000 };
    expect(cpuPercent(a, b)).toBeCloseTo(25);
    expect(cpuPercent(undefined, b)).toBeNull();
    expect(ratePerSecond(a, b, (s) => s.ioRead)).toBe(1000);
    expect(ratePerSecond(a, { ...b, sample: sample({ ioRead: -1 }) }, (s) => s.ioRead)).toBeNull();
  });
  it("日志搜索：正则，写错按普通文字找；相位环弧段首尾相接", () => {
    expect(logMatcher("err(or)?")?.("an ERROR here")).toBe(true);
    expect(logMatcher("[unclosed")?.("x [unclosed y")).toBe(true);
    expect(logMatcher("")).toBeNull();
    const arcs = ringArcs(new Map([["running", 3], ["failed", 1]]), 4, 100, 0);
    expect(arcs).toEqual([{ phase: "running", len: 75, at: 0 }, { phase: "failed", len: 25, at: 75 }]);
  });
});

describe("扩展参数表单", () => {
  const p = (x: Partial<ExtParam> & Pick<ExtParam, "name" | "kind">): ExtParam => ({ required: false, ...x });
  it("初值：契约的 default，bool 默认关，别的空", () => {
    expect(initialParams([p({ name: "signal", kind: "enum", values: ["KILL", "TERM"], default: "KILL" }), p({ name: "force", kind: "bool" }), p({ name: "on", kind: "bool", default: true }), p({ name: "image", kind: "string" }), p({ name: "n", kind: "int", default: 3 })])).toEqual({ signal: "KILL", force: false, on: true, image: "", n: "3" });
  });
  it("检查：非必填的空值和默认值不传，必填的总是传；int 要整数且不小于 min，enum 要在 values 里", () => {
    expect(checkParam(p({ name: "image", kind: "string" }), "  ")).toEqual({});
    expect(checkParam(p({ name: "image", kind: "string" }), " nginx:1 ")).toEqual({ send: "nginx:1" });
    expect(checkParam(p({ name: "image", kind: "string", required: true }), "")).toEqual({ problem: "required" });
    expect(checkParam(p({ name: "auth", kind: "secret_ref" }), "vault:registry")).toEqual({ send: "vault:registry" });
    expect(checkParam(p({ name: "force", kind: "bool", default: false }), false)).toEqual({});
    expect(checkParam(p({ name: "force", kind: "bool", default: false }), true)).toEqual({ send: true });
    expect(checkParam(p({ name: "keep", kind: "bool", default: true }), false)).toEqual({ send: false });
    const sig = p({ name: "signal", kind: "enum", values: ["KILL", "TERM"], default: "KILL" });
    expect(checkParam(sig, "KILL")).toEqual({});
    expect(checkParam(sig, "TERM")).toEqual({ send: "TERM" });
    expect(checkParam(sig, "STOP")).toEqual({ problem: "enum" });
    const n = p({ name: "replicas", kind: "int", required: true, min: 0, max: 1000 });
    expect(checkParam(n, "0")).toEqual({ send: 0 });
    expect(checkParam(n, "-1")).toEqual({ problem: "min" });
    expect(checkParam(n, "1000")).toEqual({ send: 1000 });
    expect(checkParam(n, "1001")).toEqual({ problem: "max" });
    expect(checkParam(n, "2.5")).toEqual({ problem: "int" });
    expect(checkParam(n, "")).toEqual({ problem: "required" });
  });
  it("契约里每个服务作用域的写扩展都能生成表单：参数种类都是认得的", () => {
    const kinds = new Set(extensions.flatMap((d) => d.params.map((x) => x.kind)));
    expect([...kinds].every((k) => ["string", "bool", "int", "enum", "secret_ref", "list"].includes(k))).toBe(true);
    expect(extActions(kubeService({ name: "web" })).map((a) => [a.name, a.params.map((x) => x.name + ":" + x.kind)])).toEqual([["scale", ["replicas:int"]], ["rollout.undo", ["revision:int"]]]);
  });
});

describe("新建服务", () => {
  it("启动命令按空白切分，引号里的空白不切、反斜杠转义；空的或引号没配对是 null", () => {
    expect(parseCommandLine("./run.sh --port 8080")).toEqual(["./run.sh", "--port", "8080"]);
    expect(parseCommandLine(String.raw`  /usr/bin/node "my app.js" --name='x y' a\ b `)).toEqual(["/usr/bin/node", "my app.js", "--name=x y", "a b"]);
    expect(parseCommandLine('run ""')).toEqual(["run", ""]);
    expect(parseCommandLine("   ")).toBeNull();
    expect(parseCommandLine('run "unclosed')).toBeNull();
  });
  it("端口：逗号或空白分隔，1–65535，重复合并；写错是 null", () => {
    expect(parsePorts("")).toEqual([]);
    expect(parsePorts("8080, 9090 8080")).toEqual([8080, 9090]);
    expect(parsePorts("0")).toBeNull();
    expect(parsePorts("65536")).toBeNull();
    expect(parsePorts("80a")).toBeNull();
  });
  it("表单：看不到根列表时服务目录交给后端的默认根，名字即时校验，新建后进详情；服务端的拒绝贴在表单里并带请求 ID", async () => {
    const servicesSource = createTestServicesSource({ services: fleet() });
    await renderRoute("/services/new", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    await userEvent.click(await screen.findByRole("tab", { name: "自定义 systemd 服务" }));
    const dialog = await screen.findByRole("dialog", { name: "新建服务" });
    const submit = within(dialog).getByRole("button", { name: /^新建服务/ });
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    const name = within(dialog).getByRole("textbox", { name: "服务名" });
    await userEvent.type(name, "Bad_Name");
    expect(within(dialog).getAllByText(/服务名只能用小写字母/).length).toBeGreaterThan(0);
    await userEvent.clear(name);
    await userEvent.type(name, "web");
    expect((await within(dialog).findAllByText("这个名字已经有服务在用")).length).toBeGreaterThan(0);
    await userEvent.clear(name);
    await userEvent.type(name, "airctl-x");
    expect(within(dialog).getAllByText(/留给 AirCreach 自己/).length).toBeGreaterThan(0);
    await userEvent.clear(name);
    await userEvent.type(name, "api-worker");
    // 看不到根列表：默认根只读占位，不写 home，由后端放进默认根
    expect((within(dialog).getByRole("textbox", { name: "服务根" }) as HTMLInputElement).value).toBe("默认根");
    expect(within(dialog).getByText("<默认根>/api-worker")).toBeTruthy();
    await userEvent.type(within(dialog).getByRole("textbox", { name: "启动命令" }), './run.sh --msg "hello world"');
    await userEvent.type(within(dialog).getByRole("textbox", { name: /监听端口/ }), "8080, 9090");
    await userEvent.type(within(dialog).getByRole("textbox", { name: /说明/ }), "演示服务");
    await userEvent.click(within(dialog).getByRole("button", { name: /^新建服务/ }));
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(['create api-worker @services ["./run.sh","--msg","hello world"] ports 8080,9090 演示服务']));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "新建服务" })).toBeNull());
    expect(servicesSource.data.find((s) => s.name === "api-worker")).toMatchObject({ installed: false, origin: "managed", home: "services", group: "" });
  });
  it("后端拒绝（带错误码和请求 ID）时行内说明，不关对话框、不弹整页错误", async () => {
    const servicesSource = createTestServicesSource({ services: [] });
    servicesSource.create = async () => {
      throw new ControlError(422, "argv[0] \"x\" is not allowed", "AIR-SAFETY-CHECK", "req-77", null);
    };
    await renderRoute("/services/new", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    await userEvent.click(await screen.findByRole("tab", { name: "自定义 systemd 服务" }));
    const dialog = await screen.findByRole("dialog", { name: "新建服务" });
    await userEvent.type(within(dialog).getByRole("textbox", { name: "服务名" }), "api");
    await userEvent.type(within(dialog).getByRole("textbox", { name: "启动命令" }), "x");
    await userEvent.click(within(dialog).getByRole("button", { name: /^新建服务/ }));
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toContain("没有通过安全检查");
    expect(alert.textContent).toContain('argv[0] "x" is not allowed');
    expect(alert.textContent).toContain("AIR-SAFETY-CHECK");
    expect(alert.textContent).toContain("请求 ID req-77");
    expect(screen.queryByText(/这个页面在渲染或加载时出错/)).toBeNull();
  });
  it("没有 service.create 权限：对话框写原因，列表页的“新建”不可点", async () => {
    await renderRoute("/services/new", { servicesSource: createTestServicesSource({ services: fleet() }), accessSource: createTestFactSource({ ops: { ...READS, "service.create": verdict(false, "write", "standard", "admin-required") } }) });
    const dialog = await screen.findByRole("dialog", { name: "新建服务" });
    expect(await within(dialog).findByText(renderBackendText("zh-CN", { key: "reason.admin-required" }), { exact: false })).toBeTruthy();
  });
});

describe("服务页", () => {
  it("宽屏两栏：列表、相位筛选在地址里，右栏是概况；收养入口显示候选数", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: fleet(), candidates: [candidate(), candidate({ ref: unitRef("airctl-ctl.service"), blocked: "airctl's own unit" })] });
    await renderRoute("/services?phase=failed", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const rows = await screen.findByRole("region", { name: "服务" });
    await within(rows).findByText("worker");
    expect(within(rows).queryByText("web")).toBeNull();
    expect(screen.getByRole("button", { name: /失败/, pressed: true })).toBeTruthy();
    expect(screen.getByRole("separator", { name: "调整服务列表宽度" }).getAttribute("aria-valuenow")).toBe("360");
    const fleetRegion = screen.getByRole("region", { name: "服务概况" });
    expect(within(fleetRegion).getByText("exited with status 1")).toBeTruthy();
    expect(await within(fleetRegion).findByText("1 个对象可以收养")).toBeTruthy();
    expect(screen.getByRole("button", { name: /收养/ }).textContent).toContain("1");
  });

  it("最近变化：列表行与详情都按统一的时间格式显示 changed_at，后端没有记录（0）时不显示", async () => {
    setWidth(1440);
    const ago = Math.floor(Date.now() / 1000) - 7200;
    const servicesSource = createTestServicesSource({ services: [service({ name: "web", changedAt: ago }), service({ name: "worker", changedAt: 0 })] });
    await renderRoute("/services/web", { servicesSource, accessSource: createTestFactSource({ ops: READS }) });
    const rows = await screen.findByRole("region", { name: "服务" });
    await within(rows).findByText("worker");
    const stamps = Array.from(rows.querySelectorAll("time"));
    expect(stamps.map((e) => e.textContent)).toEqual(["2小时前"]);
    expect(stamps[0]?.getAttribute("datetime")).toBe(new Date(ago * 1000).toISOString());
    expect(within(rows).getAllByText("最近变化")).toHaveLength(1);
    const detail = await screen.findByRole("region", { name: "规格" });
    expect(within(detail).getByText("最近变化")).toBeTruthy();
    expect(within(detail).getByText("2小时前")).toBeTruthy();
  });

  it("运行时事件：service.* 事件一到就重读列表（连发的合并成一次），不用等轮询；与详情无关的服务事件不重读详情", async () => {
    setWidth(1440);
    const eventStream = createTestEventStream();
    const servicesSource = createTestServicesSource({ services: [service({ name: "web", phase: "running" }), service({ name: "worker", phase: "running" })] });
    let lists = 0;
    let shows = 0;
    const counted = { ...servicesSource, list: () => (lists++, servicesSource.list()), show: (n: string) => (shows++, servicesSource.show(n)) };
    await renderRoute("/services/web", { servicesSource: counted, eventStream, accessSource: createTestFactSource({ ops: READS }) });
    const rows = await screen.findByRole("region", { name: "服务" });
    await within(rows).findByText("worker");
    await screen.findByRole("region", { name: "规格" });
    expect(eventStream.subscribers).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /失败/ })).toBeNull();
    const [l0, s0] = [lists, shows];

    const worker = servicesSource.data.find((s) => s.name === "worker");
    if (!worker) throw new Error("no worker");
    worker.phase = "failed";
    eventStream.emit({ kind: "service.phase_changed", subject: "worker", data: JSON.stringify({ phase: "failed", previous: "running" }) });
    eventStream.emit({ kind: "service.updated", subject: "worker" });
    expect(await screen.findByRole("button", { name: /失败/ })).toBeTruthy();
    expect(lists).toBe(l0 + 1);
    expect(shows).toBe(s0);

    eventStream.emit({ kind: "service.restarted", subject: "web" });
    await waitFor(() => expect(shows).toBe(s0 + 1));

    const l1 = lists;
    eventStream.emit({ kind: "monitor.alert", subject: "web" });
    eventStream.emit({ kind: "service.updated", subject: "web" });
    await waitFor(() => expect(lists).toBe(l1 + 1));
  });

  it("事件流断线时标题下出现一行不打扰的提示，重连成功后消失并重读一次（断线期间可能漏了事件）", async () => {
    setWidth(1440);
    const eventStream = createTestEventStream("live");
    const servicesSource = createTestServicesSource({ services: [service({ name: "web" })] });
    let lists = 0;
    const counted = { ...servicesSource, list: () => (lists++, servicesSource.list()) };
    await renderRoute("/services", { servicesSource: counted, eventStream, accessSource: createTestFactSource({ ops: READS }) });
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
    await renderRoute("/services", { servicesSource: createTestServicesSource({ services: fleet() }), accessSource: createTestFactSource({ ops: { ...READS, "service.candidates": verdict(false, "read", "none", "admin-required") } }) });
    await screen.findByText("worker");
    expect(screen.queryByRole("region", { name: "服务概况" })).toBeNull();
    expect(screen.getByRole("button", { name: /收养/ }).getAttribute("aria-disabled")).toBe("true");
  });

  it("操作按钮：能力描述符说不行时写后端原因；能做的点确认后才执行并重读", async () => {
    const servicesSource = createTestServicesSource({ services: fleet() });
    await renderRoute("/services/web", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const actions = await screen.findByRole("group", { name: "服务操作" });
    const start = within(actions).getByRole("button", { name: /^启动/ });
    expect(start.getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(start.getAttribute("aria-describedby") ?? "")?.textContent).toContain("the service is running");
    expect(within(actions).queryByRole("button", { name: /^开机启动/ })).toBeNull();
    await userEvent.click(within(actions).getByRole("button", { name: "停止" }));
    expect(servicesSource.calls).toEqual([]);
    expect(screen.getByText("停止 web？依赖它的服务可能受影响。")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(["stop web"]));
    expect(await screen.findByText("已停止 web")).toBeTruthy();
  });

  it("权限按资源裁决：能力允许但角色不覆盖这个服务时写权限原因", async () => {
    const access = createTestFactSource({ ops: { ...READS, ...WRITES, "service.restart@web": verdict(false, "write", "none", "out-of-scope") } });
    await renderRoute("/services/web", { servicesSource: createTestServicesSource({ services: fleet() }), accessSource: access });
    const actions = await screen.findByRole("group", { name: "服务操作" });
    await waitFor(() => expect(within(actions).getByRole("button", { name: /重启/ }).getAttribute("aria-disabled")).toBe("true"));
    expect(within(actions).getByRole("button", { name: "停止" }).getAttribute("aria-disabled")).toBeNull();
    expect(access.checks.flat().some((n) => n.op === "service.restart" && n.resource === "web")).toBe(true);
  });

  it("问不到运行时：没有能力描述符，全部操作不可用，写明原因", async () => {
    const lost = service({ name: "web", phase: "unknown", reason: "daemon unreachable", capabilities: null, systemd: null });
    await renderRoute("/services/web", { servicesSource: createTestServicesSource({ services: [lost] }), accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    expect(await screen.findByText(/现在问不到运行时/)).toBeTruthy();
    const actions = screen.getByRole("group", { name: "服务操作" });
    for (const b of within(actions).getAllByRole("button")) expect(b.getAttribute("aria-disabled")).toBe("true");
  });

  it("日志：第一页按 service.logs_tail 读最后 N 行，之后带游标跟随；正则过滤", async () => {
    const log = Array.from({ length: 30 }, (_, i) => ({ at: (1_766_000_000 + i) * 1e6, text: (i % 3 ? "GET /ok " : "ERROR boom ") + i }));
    const servicesSource = createTestServicesSource({ services: fleet(), log });
    const settingSource = createTestSettingSource({ values: { "service.logs_tail": "100" } });
    await renderRoute("/services/web/logs", { servicesSource, settingSource, accessSource: createTestFactSource({ ops: READS }) });
    const region = await screen.findByRole("log", { name: "日志" });
    await within(region).findByText("GET /ok 29");
    expect(servicesSource.logQueries[0]).toBe("web tail=100");
    servicesSource.log.push({ at: 1_766_000_100e6, text: "GET /new line" });
    await within(region).findByText("GET /new line", {}, { timeout: 3000 });
    expect(servicesSource.logQueries).toContain("web cursor=30");
    await userEvent.type(screen.getByRole("searchbox", { name: "搜索日志（正则）" }), "ERROR");
    expect(within(region).queryByText("GET /ok 29")).toBeNull();
    expect(within(region).getAllByText("ERROR").length).toBeGreaterThan(0);
  });

  it("日志深链 ?since= 从那一刻读起", async () => {
    const log = Array.from({ length: 30 }, (_, i) => ({ at: (1_766_000_000 + i) * 1e6, text: "line " + i }));
    const servicesSource = createTestServicesSource({ services: fleet(), log });
    await renderRoute("/services/web/logs?since=1766000025", { servicesSource, accessSource: createTestFactSource({ ops: READS }) });
    const region = await screen.findByRole("log", { name: "日志" });
    await within(region).findByText("line 25");
    expect(within(region).queryByText("line 24")).toBeNull();
    expect(servicesSource.logQueries[0]).toBe("web since");
  });

  it("资源：不支持采样时写后端原因；支持时显示 CPU 与内存", async () => {
    const noStats = service({ name: "timer", capabilities: capabilitiesFor("running", { stats: false }) });
    const { unmount } = await renderRoute("/services/timer/metrics", { servicesSource: createTestServicesSource({ services: [noStats] }), accessSource: createTestFactSource({ ops: READS }) });
    expect(await screen.findByText("这个服务没有资源统计")).toBeTruthy();
    expect(screen.getByText(/only for .service units/)).toBeTruthy();
    unmount();
    await renderRoute("/services/web/metrics", { servicesSource: createTestServicesSource({ services: fleet() }), accessSource: createTestFactSource({ ops: READS }) });
    const mem = await screen.findByRole("region", { name: "内存" });
    expect(await within(mem).findByText("64 MiB")).toBeTruthy();
    expect(within(mem).getByText("上限 512 MiB")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "网络" })).getByText("运行时没有记录这项计数。")).toBeTruthy();
  });

  it("资源：开启采集的服务按时间范围读统一查询层（gauge 平均、counter 速率），列出它正在触发的告警", async () => {
    const at = 1_766_000_000;
    const monitorSource = createTestMonitorSource({
      catalog: monitorCatalog(),
      series: [
        { metric: "cpu", unit: "cores", points: [{ at: at - 60, value: 0.25 }, { at, value: 0.5 }] },
        { metric: "restarts", unit: "count", points: [{ at, value: 0.05 }] },
      ],
      alerts: [{ service: "web", rule: { metric: "cpu", op: ">", threshold: 0.4, forSeconds: 60 }, measure: 0.5, since: at - 120 }, { service: "api", rule: { metric: "up", op: "<", threshold: 1, forSeconds: 0 }, measure: 0, since: at }],
    });
    const servicesSource = createTestServicesSource({ services: fleet(), details: { web: { monitor: { enabled: true, paths: [], externalDeps: [], collect: { enabled: true, intervalSeconds: 30, metrics: ["cpu", "restarts"], retentionDays: 0 }, alerts: [] } } } });
    const ops = { ...READS, "service.monitor.query": verdict(true), "service.monitor.catalog": verdict(true), "service.monitor.alerts": verdict(true) };
    await renderRoute("/services/web/metrics", { servicesSource, monitorSource, accessSource: createTestFactSource({ ops }) });
    const section = await screen.findByRole("region", { name: "采集时序" });
    expect(await within(section).findByText("50%")).toBeTruthy();
    expect(within(section).getByText("3 次/分")).toBeTruthy();
    expect(within(section).getByText("每 30 秒采集一次，经统一查询层读出（告警评估读同一份序列）。")).toBeTruthy();
    const firing = within(section).getByRole("list", { name: "正在触发的告警" });
    expect(within(firing).getAllByRole("alert").map((li) => li.textContent)).toEqual([expect.stringContaining("cpu > 0.4 for 60s")]);
    expect(monitorSource.queries.map((q) => [q.metrics, q.agg, q.lastSeconds, q.stepSeconds])).toEqual([[["cpu"], "avg", 3600, 30], [["restarts"], "rate", 3600, 30]]);
    await userEvent.click(within(section).getByRole("radio", { name: "24h" }));
    await waitFor(() => expect(monitorSource.queries.slice(2).map((q) => [q.lastSeconds, q.stepSeconds])).toEqual([[86400, 600], [86400, 600]]));
  });

  it("资源：未开启采集时不请求时序；不是管理员时说明只有管理员能读", async () => {
    const monitorSource = createTestMonitorSource();
    const { unmount } = await renderRoute("/services/web/metrics", { servicesSource: createTestServicesSource({ services: fleet() }), monitorSource, accessSource: createTestFactSource({ ops: { ...READS, "service.monitor.query": verdict(true) } }) });
    expect(await screen.findByText(/未开启指标采集/)).toBeTruthy();
    expect(monitorSource.queries).toEqual([]);
    unmount();
    const collecting = createTestServicesSource({ services: fleet(), details: { web: { monitor: { enabled: true, paths: [], externalDeps: [], collect: { enabled: true, intervalSeconds: 0, metrics: [], retentionDays: 0 }, alerts: [] } } } });
    await renderRoute("/services/web/metrics", { servicesSource: collecting, monitorSource, accessSource: createTestFactSource({ ops: { ...READS, "service.monitor.query": verdict(false, "read", "none", "admin-required") } }) });
    expect(await screen.findByText("只有管理员能读采集的时序。")).toBeTruthy();
    expect(monitorSource.queries).toEqual([]);
  });

  it("新建：管理员看得到根列表时默认选中后端标记的默认根（不认固定根名），新建时带上它", async () => {
    const servicesSource = createTestServicesSource({ services: fleet() });
    const monitorSource = createTestMonitorSource({ roots: [serviceRoot({ default: false }), serviceRoot({ name: "apps", default: true, builtin: false })] });
    await renderRoute("/services/new", { servicesSource, monitorSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN, "service.discovery.config.get": verdict(true) } }) });
    await userEvent.click(await screen.findByRole("tab", { name: "自定义 systemd 服务" }));
    const dialog = await screen.findByRole("dialog", { name: "新建服务" });
    await userEvent.type(within(dialog).getByRole("textbox", { name: "服务名" }), "api-worker");
    await waitFor(() => expect(within(dialog).getByRole("combobox", { name: "服务根" }).textContent).toContain("apps · 默认"));
    expect(within(dialog).getByText("/aircreach/apps/api-worker")).toBeTruthy();
    await userEvent.type(within(dialog).getByRole("textbox", { name: "启动命令" }), "./run.sh");
    await userEvent.click(within(dialog).getByRole("button", { name: /^新建服务/ }));
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(['create api-worker @apps ["./run.sh"]']));
  });

  it("收养：先预览（dry run），预览前确认不可点；确认后才带着预览摘要正式提交", async () => {
    const servicesSource = createTestServicesSource({ services: fleet(), candidates: [candidate({ ref: unitRef("grafana-server.service") }), candidate({ ref: unitRef("airctl-ctl.service"), blocked: "airctl's own unit" })] });
    await renderRoute("/services/adopt", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect(within(dialog).getByRole("radio", { name: /airctl-ctl.service/ }).getAttribute("aria-disabled")).toBe("true");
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
    await renderRoute("/services/adopt?source=unit&ref=nginx.service&step=service", { servicesSource: createTestServicesSource({ services: [service({ name: "web" })], candidates: [candidate()] }), settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    expect(await screen.findByText("没有可以接手的服务")).toBeTruthy();
    expect(screen.getByText(/可以在网页新建一个/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^预览/ }).getAttribute("aria-disabled")).toBe("true");
  });

  it("Unit 面板只给管理员：没有权限写原因，有权限显示 drop-in 原文", async () => {
    const { unmount } = await renderRoute("/services/web/x/systemd.unit", { servicesSource: createTestServicesSource({ services: fleet() }), accessSource: createTestFactSource({ ops: { ...READS, "service.unit": verdict(false, "read", "none", "admin-required") } }) });
    expect(await screen.findByText(renderBackendText("zh-CN", { key: "reason.admin-required" }), { exact: false })).toBeTruthy();
    unmount();
    await renderRoute("/services/web/x/systemd.unit", { servicesSource: createTestServicesSource({ services: fleet(), unitText: "[Service]\nUser=web" }), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    expect(await screen.findByText("[Service]")).toBeTruthy();
    expect(screen.getByText("User")).toBeTruthy();
  });

  it("Docker 未安装：运行时整类不出现（没有运行时筛选，概况里没有 docker）", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: fleet() });
    const runtimesSource = createTestRuntimesSource({ runtimes: { systemd: runtimeStatus("ready"), docker: runtimeStatus("not_installed", { reason: "no socket at /run/docker.sock" }) } });
    await renderRoute("/services", { servicesSource, runtimesSource, accessSource: createTestFactSource({ ops: READS }) });
    const fleetRegion = await screen.findByRole("region", { name: "服务概况" });
    const runtimes = await within(fleetRegion).findByRole("region", { name: "运行时" });
    expect(within(runtimes).getByText("systemd")).toBeTruthy();
    expect(within(runtimes).queryByText("docker")).toBeNull();
    expect(screen.queryByRole("group", { name: "按运行时筛选" })).toBeNull();
  });

  it("Docker 就绪：出现运行时筛选；容器动作能不能点看 capabilities（运行中可停可重启，不能 reload、不改开机自启）", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [service({ name: "web" }), containerService({ name: "grafana-c" })] });
    const runtimesSource = createTestRuntimesSource({ runtimes: { systemd: runtimeStatus("ready"), docker: runtimeStatus("ready", { version: "27.3.1" }) } });
    await renderRoute("/services/grafana-c", { servicesSource, runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const actions = await screen.findByRole("group", { name: "服务操作" });
    const state = Object.fromEntries(within(actions).getAllByRole("button").map((b) => [b.textContent, b.getAttribute("aria-disabled") === "true" ? document.getElementById(b.getAttribute("aria-describedby") ?? "")?.textContent ?? "?" : "ok"]));
    expect(state).toEqual({ "停止": "ok", "重启": "ok", ["启动" + "not while the container is running"]: "not while the container is running", ["重载" + NO_RELOAD]: NO_RELOAD, "取消开机启动": "ok" });
    expect(screen.queryByText("只观测")).toBeNull();
    expect(screen.getAllByText("grafana/grafana:11.3.0").length).toBeGreaterThan(0);
    const group = screen.getByRole("group", { name: "按运行时筛选" });
    await userEvent.click(within(group).getByRole("button", { name: /docker/ }));
    await waitFor(() => expect(screen.queryByRole("link", { name: /^web/ })).toBeNull());
    expect(servicesSource.calls).toEqual([]);
    await userEvent.click(within(actions).getByRole("button", { name: "停止" }));
    const confirm = screen.queryByRole("button", { name: "确认" });
    if (confirm) await userEvent.click(confirm);
    await waitFor(() => expect(servicesSource.calls).toEqual(["stop grafana-c"]));
    await waitFor(() => expect(within(actions).getByRole("button", { name: /^启动/ }).getAttribute("aria-disabled")).toBeNull());
  });

  it("只登记的服务：生命周期按钮完全照后端能力表不可点并写后端原因，日志和资源照常", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [service({ name: "web" }), containerService({ name: "minio", origin: "registered", status: "running" })] });
    await renderRoute("/services/minio", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }) });
    const actions = await screen.findByRole("group", { name: "服务操作" });
    const buttons = within(actions).getAllByRole("button");
    expect(buttons).toHaveLength(5);
    const ext = within(await screen.findByRole("group", { name: "容器操作" })).getAllByRole("button");
    expect(ext.length).toBeGreaterThan(0);
    for (const b of [...buttons, ...ext]) {
      expect(b.getAttribute("aria-disabled")).toBe("true");
      expect(document.getElementById(b.getAttribute("aria-describedby") ?? "")?.textContent).toContain("service minio is registered; AirCreach never changes it");
    }
    expect(screen.getByRole("link", { name: "进程" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "日志" })).toBeTruthy();
    expect(screen.queryByText("只观测")).toBeNull();
    expect(servicesSource.calls).toEqual([]);
  });

  it("运行时停着：管理员可以启动（runtime.start），成功后重新探测", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: fleet() });
    const runtimesSource = createTestRuntimesSource({ runtimes: { systemd: runtimeStatus("ready"), docker: runtimeStatus("stopped", { reason: "docker.service is inactive" }) } });
    await renderRoute("/services", { servicesSource, runtimesSource, accessSource: createTestFactSource({ ops: { ...READS, "runtime.start": verdict(true, "write", "standard") } }) });
    expect(await screen.findByText("docker.service is inactive")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "启动 docker" }));
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(runtimesSource.calls).toEqual(["runtime.start docker"]));
    await waitFor(() => expect(screen.queryByText("docker.service is inactive")).toBeNull());
    expect(screen.queryByRole("button", { name: "启动 docker" })).toBeNull();
  });

  it("收养容器：候选按 unit / 容器分组；名字默认取容器名，即时校验；先预览，确认后带摘要提交", async () => {
    const cands = [candidate(), candidate({ source: "container", ref: containerRef("Grafana_OSS"), summary: "running (grafana/grafana-oss:11)" })];
    const servicesSource = createTestServicesSource({ services: fleet(), candidates: cands });
    await renderRoute("/services/adopt", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect(within(dialog).getByRole("region", { name: "systemd unit" })).toBeTruthy();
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

  it("Docker 扩展动作：能不能点看 capabilities.ext（运行中不能恢复），点击确认后写 service.ext，状态变了按钮跟着变", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [containerService({ name: "grafana-c" })] });
    await renderRoute("/services/grafana-c", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES, ...EXT_WRITES } }) });
    const group = await screen.findByRole("group", { name: "容器操作" });
    const state = () =>
      Object.fromEntries(
        within(group).getAllByRole("button").map((b) => {
          const why = b.getAttribute("aria-disabled") === "true" ? document.getElementById(b.getAttribute("aria-describedby") ?? "")?.textContent ?? "?" : "";
          return [(b.textContent ?? "").replace(why, ""), why || "ok"];
        }),
      );
    expect(state()).toEqual({ "暂停": "ok", "恢复": "not while the container is running", "发信号终止": "ok", "清空日志": "ok", "接入网络": "ok", "断开网络": "ok", "重建": "ok", "删除容器": "ok", "彻底删除": "ok" });
    await userEvent.click(within(group).getByRole("button", { name: "暂停" }));
    expect(await screen.findByText(/暂停 grafana-c？/)).toBeTruthy();
    expect(servicesSource.calls).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(["ext pause grafana-c"]));
    await waitFor(() => expect(state()["恢复"]).toBe("ok"));
    expect(state()["暂停"]).toBe("not while the container is paused");
  });

  it("Docker 扩展动作：有参数的先在对话框里填，只带填了的；高危的按权限快照长按；没有权限的不可点并写原因", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [containerService({ name: "grafana-c" })] });
    const ops = { ...READS, ...WRITES, ...EXT_WRITES, "service.ext.docker.remove": verdict(false, "write", "none", "admin-required") };
    await renderRoute("/services/grafana-c", { servicesSource, accessSource: createTestFactSource({ ops }) });
    const group = await screen.findByRole("group", { name: "容器操作" });
    await userEvent.click(within(group).getByRole("button", { name: "发信号终止" }));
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
    const remove = within(group).getByRole("button", { name: /^删除容器/ });
    expect(remove.getAttribute("aria-disabled")).toBe("true");
    const purge = within(group).getByRole("button", { name: "彻底删除" });
    await userEvent.click(purge);
    const purgeDialog = await screen.findByRole("dialog", { name: "彻底删除 grafana-c" });
    expect(within(purgeDialog).getByRole("switch", { name: "容器在运行也删除" })).toBeTruthy();
    expect(within(purgeDialog).getByRole("button", { name: /^彻底删除/ }).getAttribute("data-phase")).toBe("idle");
    expect(servicesSource.calls).toHaveLength(1);
  });

  it("运行时面板：标签按 capabilities.panels 出现，表格与日志各按种类渲染；systemd 服务没有", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [service({ name: "web" }), containerService({ name: "grafana-c" })] });
    const accessSource = createTestFactSource({ ops: { ...READS, ...WRITES, ...EXT_WRITES } });
    await renderRoute("/services/grafana-c/x/docker.top", { servicesSource, accessSource });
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
    await renderRoute("/services/web", { servicesSource: createTestServicesSource({ services: [service({ name: "web" })] }), accessSource: createTestFactSource({ ops: { ...READS, ...WRITES, ...EXT_WRITES } }) });
    await screen.findByRole("group", { name: "服务操作" });
    expect(screen.queryByRole("group", { name: "容器操作" })).toBeNull();
    expect(screen.queryByRole("link", { name: "进程" })).toBeNull();
  });

  it("收养进程：进程候选单独一组，显示 PID、命令、用户、年龄；blocked 的禁用并写后端原因", async () => {
    const cands = [candidate(), processCandidate(), processCandidate({ pid: 900, argv: ["python3", "worker.py"], exe: "/usr/bin/python3", user: "app" }, "managed by pm2")];
    await renderRoute("/services/adopt", { servicesSource: createTestServicesSource({ services: fleet(), candidates: cands }), settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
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
    expect(blocked.textContent).toContain("managed by pm2");
  });

  it("收养进程：命名服务、只按名字勾选环境变量；预览展示计划步骤与后端说明；先预览，确认后带摘要提交", async () => {
    const servicesSource = createTestServicesSource({ services: fleet(), candidates: [processCandidate()] });
    // 点击档（权限快照给什么档就按什么档）：确认问题写明要停掉进程；hold 档由其他收养测试覆盖
    await renderRoute("/services/adopt", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN, "service.adopt": verdict(true, "write", "standard") } }) });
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
    expect(within(dialog).getByText(/handover fails|if the handover fails/)).toBeTruthy();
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
    await renderRoute("/services/adopt?source=process&ref=4242&step=service&target=api-worker", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect(await within(dialog).findByText(/已创建、未安装的服务，进程会交给它/)).toBeTruthy();
    expect(within(dialog).queryByRole("combobox", { name: "服务根" })).toBeNull();
    expect(within(dialog).queryByRole("switch")).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: "预览" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(["preview pid 4242 -> api-worker"]));
  });

  it("收养进程：名字被别的服务占用时即时提示，不能预览", async () => {
    await renderRoute("/services/adopt?source=process&ref=4242&step=service&target=web", { servicesSource: createTestServicesSource({ services: fleet(), candidates: [processCandidate()] }), settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect((await within(dialog).findAllByText("这个名字已经有服务在用")).length).toBeGreaterThan(0);
    expect(within(dialog).getByRole("button", { name: /^预览/ }).getAttribute("aria-disabled")).toBe("true");
  });

  it("收养容器：同名容器已有 docker 服务时是换绑，名字取它、不选服务目录", async () => {
    const servicesSource = createTestServicesSource({ services: [...fleet(), containerService({ name: "cache", origin: "adopted", ref: containerRef("redis", "old000000000") })], candidates: [candidate({ source: "container", ref: containerRef("redis"), summary: "running (redis:7)" })] });
    await renderRoute("/services/adopt?source=container&ref=redis&step=service", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect(((await within(dialog).findByRole("textbox", { name: "服务名" })) as HTMLInputElement).value).toBe("cache");
    expect(within(dialog).queryByRole("combobox", { name: "服务根" })).toBeNull();
    expect(within(dialog).getByText(/换绑到现在这个容器/)).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "预览" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(["preview redis -> cache"]));
  });
});

describe("自动发现登记的服务", () => {
  it("模型：未接管才是仅观察；接管入口按 compose 项目或容器去收养向导；已归属的候选不算可收养", () => {
    const shop = composeService({ project: "shop", auto: true, pinned: false });
    expect(isAutoObserved(shop)).toBe(true);
    expect(isAutoObserved({ auto: true, pinned: true })).toBe(false);
    expect(takeOverSearch(shop)).toEqual({ source: "compose", ref: "shop", target: "shop", step: "service" });
    expect(takeOverSearch(containerService({ name: "cache", ref: containerRef("redis") }))).toEqual({ source: "container", ref: "redis", target: "cache", step: "service" });
    expect(placementText({ home: "apps", group: "team/x" })).toBe("apps / team/x");
    expect(placementText({ home: "", group: "" })).toBe("");
    expect(openCandidates([candidate({}), candidate({ service: "web" }), candidate({ blocked: "managed by pm2" })])).toHaveLength(1);
  });

  it("详情：自动发现 · 仅观察，给接管入口；已接管的只标已接管", async () => {
    const servicesSource = createTestServicesSource({ services: [...fleet(), composeService({ project: "shop", auto: true, pinned: false }), containerService({ name: "cache", auto: true, pinned: true })] });
    const { unmount } = await renderRoute("/services/shop", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    expect(await screen.findByText("自动发现 · 仅观察")).toBeTruthy();
    const link = screen.getByRole("link", { name: "接管" });
    expect(link.getAttribute("href")).toContain("/services/adopt");
    expect(link.getAttribute("href")).toContain("source=compose");
    expect(link.getAttribute("href")).toContain("target=shop");
    unmount();
    await renderRoute("/services/cache", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    expect(await screen.findByText("已接管")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "接管" })).toBeNull();
  });

  it("列表：仅观察的服务带自动发现标记；服务目录位置在详情的契约里", async () => {
    const servicesSource = createTestServicesSource({ services: [service({ name: "web", home: "apps", group: "edge" }), composeService({ project: "shop", auto: true, pinned: false })] });
    const { unmount } = await renderRoute("/services", { servicesSource, accessSource: createTestFactSource({ ops: READS }) });
    const row = (await screen.findAllByText("shop"))[0]?.closest("a");
    if (!row) throw new Error("no row");
    expect(within(row).getByText("自动发现")).toBeTruthy();
    const web = screen.getAllByText("web")[0]?.closest("a");
    expect(web && within(web).queryByText("自动发现")).toBeNull();
    unmount();
    await renderRoute("/services/web", { servicesSource, accessSource: createTestFactSource({ ops: READS }) });
    expect((await screen.findAllByText("apps / edge")).length).toBeGreaterThan(0);
  });

  it("收养向导：已认领的 unit 不能选；已认领的容器只能用认领它的名字，自动登记的就是接管", async () => {
    const cache = containerService({ name: "cache", auto: true, pinned: false, ref: containerRef("redis") });
    const servicesSource = createTestServicesSource({
      services: [...fleet(), cache],
      candidates: [candidate({ ref: unitRef("airctl-web.service"), service: "web" }), candidate({ source: "container", ref: containerRef("redis"), summary: "running (redis:7)", service: "cache", docker: { project: "", image: "redis:7", status: "running", members: [] } })],
    });
    await renderRoute("/services/adopt", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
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

describe("Kubernetes 工作负载", () => {
  it("模型：工作负载名、建议服务名、CPU 取有效的那个（cpu_rate 或 cpu_ns，-1 视为无数据）", () => {
    const web = kubeService({ name: "web" });
    expect(refName(web.ref)).toBe("default/deployment/web");
    expect(suggestedWorkloadName(workloadOf("Billing_API"), [])).toBe("billing-api");
    expect(suggestedWorkloadName(workloadOf("web"), [web, kubeService({ name: "other", native: { name: "other" } })])).toBe("web");
    expect(suggestedWorkloadName(workloadOf("web", { uid: "new" }), [kubeService({ name: "front", native: { name: "web" } })])).toBe("front");
    const a = { sample: sample({ cpuNs: -1, cpuRate: 2_000_000_000 }), receivedAt: 10_000 };
    const b = { sample: sample({ cpuNs: -1, cpuRate: 500_000_000 }), receivedAt: 12_000 };
    expect(cpuPercent(a, b)).toBeCloseTo(50);
    expect(cpuPercent(a, { sample: sample({ cpuNs: -1, cpuRate: -1 }), receivedAt: 12_000 })).toBeNull();
    expect(installedRuntimes({ systemd: runtimeStatus("ready"), kube: runtimeStatus("not_installed") })).toEqual(["systemd"]);
    expect(installedRuntimes({ kube: runtimeStatus("ready"), docker: runtimeStatus("ready"), systemd: runtimeStatus("ready") })).toEqual(["systemd", "docker", "kube"]);
  });

  it("没装 kubernetes：整类不出现，已登记的 kube 服务照样在列表里", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [service({ name: "web" }), kubeService({ name: "legacy", origin: "registered" })] });
    const runtimesSource = createTestRuntimesSource({ runtimes: { systemd: runtimeStatus("ready"), kube: runtimeStatus("not_installed", { reason: "no kubeconfig" }) } });
    await renderRoute("/services", { servicesSource, runtimesSource, accessSource: createTestFactSource({ ops: READS }) });
    const runtimes = await within(await screen.findByRole("region", { name: "服务概况" })).findByRole("region", { name: "运行时" });
    expect(within(runtimes).queryByText("kube")).toBeNull();
    expect(screen.queryByRole("group", { name: "按运行时筛选" })).toBeNull();
    expect(await screen.findByRole("link", { name: /^legacy/ })).toBeTruthy();
  });

  it("详情：副本、就绪、镜像；GitOps 管着时写提示；扩展动作照后端能力（HPA 管副本时不能缩放，StatefulSet 不能回滚）", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({
      services: [kubeService({ name: "web" }), kubeService({ name: "api", native: { name: "api", kind: "statefulset", hpa: "api-hpa", managedBy: "argocd", helm: true } })],
    });
    const accessSource = createTestFactSource({ ops: { ...READS, ...WRITES, ...EXT_WRITES } });
    const { unmount } = await renderRoute("/services/web", { servicesSource, accessSource });
    const group = await screen.findByRole("group", { name: "工作负载操作" });
    const state = () =>
      Object.fromEntries(
        within(group).getAllByRole("button").map((b) => {
          const why = b.getAttribute("aria-disabled") === "true" ? document.getElementById(b.getAttribute("aria-describedby") ?? "")?.textContent ?? "?" : "";
          return [(b.textContent ?? "").replace(why, ""), why || "ok"];
        }),
      );
    expect(state()).toEqual({ "调整副本数": "ok", "回滚修订": "ok" });
    expect(screen.getAllByText("registry.example/web:1.4.2").length).toBeGreaterThan(0);
    unmount();
    await renderRoute("/services/api", { servicesSource, accessSource });
    const group2 = await screen.findByRole("group", { name: "工作负载操作" });
    const buttons = Object.fromEntries(within(group2).getAllByRole("button").map((b) => [(b.textContent ?? "").slice(0, 5), b.getAttribute("aria-disabled") === "true"]));
    expect(Object.values(buttons)).toEqual([true, true]);
    expect((await screen.findAllByText(/argocd/)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/helm upgrade/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("api-hpa").length).toBeGreaterThan(0);
  });

  it("参数初值：契约的 default 优先，其次服务现状里同名的值；from 按 list / field 取可选值", () => {
    const p = (x: Partial<ExtParam> & Pick<ExtParam, "name" | "kind">): ExtParam => ({ required: false, ...x });
    expect(initialParams([p({ name: "replicas", kind: "int" })], { replicas: 3 })).toEqual({ replicas: "3" });
    expect(initialParams([p({ name: "replicas", kind: "int", default: 2 })], { replicas: 3 })).toEqual({ replicas: "2" });
    expect(initialParams([p({ name: "revision", kind: "int" })], { replicas: 3 })).toEqual({ revision: "" });
    const from = { read: "history", list: "revisions", field: "revision" };
    expect(pickOptions({ revisions: [{ revision: 7 }, { revision: 6 }, { revision: 7 }, { other: 1 }] }, from)).toEqual(["7", "6"]);
    expect(pickOptions({ revisions: null }, from)).toEqual([]);
    expect(paramSourceOp("kube", p({ name: "revision", kind: "int", from }))).toBe("service.ext.kube.history");
    expect(paramSourceOp("docker", p({ name: "revision", kind: "int", from }))).toBeNull();
  });

  it("缩放：replicas 是契约声明的必填整数（1…1000），初值是现在的副本数；确认后带着 replicas 写 service.ext.kube.scale，副本数跟着变", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [kubeService({ name: "web", native: { replicas: 3 } })] });
    await renderRoute("/services/web", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES, ...EXT_WRITES } }) });
    await userEvent.click(await screen.findByRole("button", { name: "调整副本数" }));
    const dialog = await screen.findByRole("dialog", { name: "调整副本数 web" });
    const replicas = within(dialog).getByRole("spinbutton", { name: /副本数/ }) as HTMLInputElement;
    expect(replicas.value).toBe("3");
    expect(replicas.min).toBe("1");
    expect(replicas.max).toBe("1000");
    const run = () => within(dialog).getByRole("button", { name: /^调整副本数/ });
    expect(within(dialog).queryByText("必填")).toBeNull();
    for (const [bad, why] of [["0", "要是不小于 1 的整数"], ["1001", "要是不大于 1000 的整数"], ["2.5", "要是整数"]] as const) {
      await userEvent.clear(replicas);
      await userEvent.type(replicas, bad);
      expect(within(dialog).getAllByText(why).length).toBeGreaterThan(0);
      expect(run().getAttribute("aria-disabled")).toBe("true");
    }
    await userEvent.clear(replicas);
    expect(within(dialog).getAllByText("必填").length).toBeGreaterThan(0);
    await userEvent.type(replicas, "5");
    await userEvent.click(run());
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(['ext scale web {"replicas":5}']));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "调整副本数 web" })).toBeNull());
    expect(servicesSource.data[0]?.kube?.replicas).toBe(5);
  });

  it("回滚：revision 按契约的 from 从修订历史里选（读 service.ext.kube.history），没选不能提交；高危的按权限快照长按", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [kubeService({ name: "web" })] });
    await renderRoute("/services/web", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...WRITES, ...EXT_WRITES } }) });
    await userEvent.click(await screen.findByRole("button", { name: "回滚修订" }));
    const dialog = await screen.findByRole("dialog", { name: "回滚修订 web" });
    const run = within(dialog).getByRole("button", { name: /^回滚修订/ });
    expect(run.getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(await within(dialog).findByRole("combobox", { name: /修订/ }));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(REVISIONS.map((r) => String(r.revision)));
    await userEvent.click(screen.getByRole("option", { name: String(REVISIONS[1]?.revision) }));
    await waitFor(() => expect(run.getAttribute("aria-disabled")).toBeNull());
    expect(servicesSource.calls).toContain("options service.ext.kube.history web");
    expect(run.getAttribute("data-phase")).toBe("idle");
    expect(servicesSource.calls.filter((c) => c.startsWith("ext"))).toEqual([]);
  });
  it("面板：Pod 与关联对象渲染成表格，HPA 是键值，修订历史显示当前；标签按 capabilities.panels", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({ services: [kubeService({ name: "web", native: { replicas: 2, hpa: "web-hpa" } })] });
    const accessSource = createTestFactSource({ ops: { ...READS, ...WRITES, ...EXT_WRITES } });
    await renderRoute("/services/web/x/kube.pods", { servicesSource, accessSource });
    const pods = await screen.findByRole("table");
    expect(within(pods).getByRole("columnheader", { name: "重启" })).toBeTruthy();
    expect(within(pods).getByText("10.42.0.10")).toBeTruthy();
    expect(within(pods).getAllByText("是").length).toBe(2);
    for (const label of ["Pod", "关联对象", "自动伸缩", "修订历史"]) expect(screen.getByRole("link", { name: label })).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: "关联对象" }));
    expect(await screen.findByText("web.example.com")).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Ingress" })).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: "自动伸缩" }));
    expect(await screen.findByText("最多副本")).toBeTruthy();
    expect(screen.getByText("10")).toBeTruthy();
    await userEvent.click(screen.getByRole("link", { name: "修订历史" }));
    const history = await screen.findByRole("table");
    expect(within(history).getByText("#6")).toBeTruthy();
    expect(within(history).getByText("registry.example/web:1.4.0")).toBeTruthy();
    expect(servicesSource.calls).toEqual(expect.arrayContaining(["panel kube.pods web", "panel kube.related web", "panel kube.hpa web", "panel kube.history web"]));
  });

  it("收养：工作负载单独一组；GitOps 管着的显示观测到的工具、选了之后后端拒绝的原因原样显示", async () => {
    const cands = [workloadCandidate("web"), workloadCandidate("gitops-app", {}, "argocd")];
    const servicesSource = createTestServicesSource({ services: fleet(), candidates: cands });
    await renderRoute("/services/adopt", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    const group = within(dialog).getByRole("region", { name: "Kubernetes 工作负载" });
    expect(within(group).getByText("观测到：argocd（只能登记）")).toBeTruthy();
    expect(within(group).getAllByRole("radio")).toHaveLength(2);
    await userEvent.click(within(group).getByRole("radio", { name: /gitops-app/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "下一步" }));
    expect(((await within(dialog).findByRole("textbox", { name: "服务名" })) as HTMLInputElement).value).toBe("gitops-app");
    expect(within(dialog).getByText(/只能登记、不能收养/)).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "预览" }));
    expect(await within(dialog).findByText(/managed by argocd: register it \(observed\) instead of adopting it/)).toBeTruthy();
    const refusal = within(dialog).getByRole("alert");
    expect(refusal.textContent).toContain("没有通过安全检查");
    expect(refusal.textContent).toContain("请求 ID req-adopt-1");
    expect(within(dialog).queryByText(/这个页面在渲染或加载时出错/)).toBeNull();
    expect(servicesSource.calls).toEqual([]);
  });

  it("收养：工作负载新建一条记录，名字默认取工作负载名；预览显示身份与副本数，确认后带摘要提交", async () => {
    const servicesSource = createTestServicesSource({ services: fleet(), candidates: [workloadCandidate("Billing_API", { replicas: 4 })] });
    await renderRoute("/services/adopt?source=workload&ref=default%2Fdeployment%2FBilling_API&step=service", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect(((await within(dialog).findByRole("textbox", { name: "服务名" })) as HTMLInputElement).value).toBe("billing-api");
    expect(within(dialog).queryByRole("combobox", { name: "服务根" })).toBeNull();
    await userEvent.click(within(dialog).getByRole("button", { name: "预览" }));
    expect(await within(dialog).findByText("deployment · default/Billing_API")).toBeTruthy();
    expect(within(dialog).getByText("4")).toBeTruthy();
    expect(servicesSource.calls).toEqual(["preview default/deployment/Billing_API -> billing-api"]);
    await userEvent.click(within(dialog).getByRole("button", { name: "确认收养" }));
    await confirmTyped("billing-api");
    await waitFor(() => expect(servicesSource.calls[1]).toBe("adopt default/deployment/Billing_API -> billing-api p-billing-api-default/deployment/Billing_API"));
  });

  it("收养：同一个工作负载已有 kube 服务时是换绑，名字取它", async () => {
    const existing = kubeService({ name: "front", native: { name: "web" } });
    const servicesSource = createTestServicesSource({ services: [...fleet(), existing], candidates: [workloadCandidate("web")] });
    await renderRoute("/services/adopt?source=workload&ref=default%2Fdeployment%2Fweb&step=service", { servicesSource, settingSource: typedConfirm(), accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    const dialog = await screen.findByRole("dialog", { name: "收养" });
    expect(((await within(dialog).findByRole("textbox", { name: "服务名" })) as HTMLInputElement).value).toBe("front");
    expect(within(dialog).getByText(/换绑到现在这个/)).toBeTruthy();
  });
});
