import { describe, expect, it } from "vitest";
import { extensions } from "../../contract/catalog/extensions";
import { checkParam, initialParams, type ExtParam } from "./ext";
import {
  parseCommandLine,
  parsePorts,
  actionSupport,
  bootEnabled,
  candidateMatches,
  commandLine,
  serviceNameProblem,
  suggestedName,
  suggestedProcessName,
  dockerPort,
  dockerStarted,
  cpuPercent,
  filterServices,
  isDrifted,
  logMatcher,
  ratePerSecond,
  ringArcs,
  phaseCounts,
  isAutoObserved,
  openCandidates,
  placementText,
  takeOverSearch,
} from "./model";
import { parseAdoptSearch, parseLogSearch, parseServiceSearch } from "./search";
import { installedRuntimes } from "../runtimes/model";
import { runtimeStatus } from "../runtimes/testing";
import {
  composeRef,
  composeService,
  capabilitiesFor,
  candidate,
  containerRef,
  containerService,
  lifecycleRefusal,
  processCandidate,
  processInfo,
  dockerNative,
  sample,
  sampleServiceFleet as fleet,
} from "./testing";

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
    expect(actionSupport(web, "start")).toEqual({ ok: false, reason: { key: "err.detail.service.not_while_phase", args: { phase: "running" } } });
    expect(actionSupport(web, "stop").ok).toBe(true);
    expect(actionSupport(grafana, "start")).toEqual({ ok: false, reason: { key: "" } });
    expect(capabilitiesFor("running", { canReload: false }).ops.reload?.reason).toEqual({ key: "err.detail.systemd.no_reload" });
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
    expect(lifecycleRefusal({ name: "x", origin: "registered", installed: true })).toEqual({ key: "err.detail.service.registered", args: { name: "x" } });
    expect(lifecycleRefusal({ name: "x", origin: "adopted", installed: false })).toEqual({ key: "" });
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
});

describe("自动发现登记的服务模型", () => {
  it("模型：未接管才是仅观察；接管入口按 compose 项目或容器去收养向导；已归属的候选不算可收养", () => {
    const shop = composeService({ project: "shop", auto: true, pinned: false });
    expect(isAutoObserved(shop)).toBe(true);
    expect(isAutoObserved({ auto: true, pinned: true })).toBe(false);
    expect(takeOverSearch(shop)).toEqual({ source: "compose", ref: "shop", target: "shop", step: "service" });
    expect(takeOverSearch(containerService({ name: "cache", ref: containerRef("redis") }))).toEqual({ source: "container", ref: "redis", target: "cache", step: "service" });
    expect(placementText({ home: "apps", group: "team/x" })).toBe("apps / team/x");
    expect(placementText({ home: "", group: "" })).toBe("");
    expect(openCandidates([candidate({}), candidate({ service: "web" }), candidate({ blocked: { key: "result.candidate.blocked.managed", args: { manager: "pm2" } } })])).toHaveLength(1);
  });
});
