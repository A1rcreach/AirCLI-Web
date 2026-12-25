import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSettingSource } from "../../settings/testing";
import { adoptRefOf, categoryCounts, filterFindings, filterItems, modeText, parseMonitorSearch, scanScopeOf, scopeProblem, sortPending } from "./model";
import { defaultHome, defaultOnly, groupProblem, managedRoots, placementProblem, rootOfDraft, rootProblem, serviceDir, draftOf, withDefault } from "../services/roots";
import { alertsProblem, collectProblem, effectiveCollect, emptyCollect, mergeSeries, ruleText, seriesQueries, valueKind, wireRule, toRule } from "../service-alerts/series";
import { managedScope } from "./source";
import { TEST_ROOT, createTestDiscoverySource, discoveryObject, finding, monitorItem, pendingObject } from "./testing";
import { createTestServiceAlertsSource, monitorCatalog } from "../service-alerts/testing";
import { sortAlerts } from "../service-alerts/model";
import { createTestServicesSource, serviceRoot } from "../services/testing";

const OPS = {
  "service.discovery.items": verdict(true),
  "service.monitor.findings": verdict(true),
  "service.monitor.scan": verdict(true, "write", "standard"),
  "service.monitor.check": verdict(true),
  "service.monitor.observe": verdict(true),
  "service.discovery.config.get": verdict(true),
  "service.discovery.config.set": verdict(true, "write", "standard"),
  "service.discovery.pending": verdict(true),
  "service.discovery.ignore": verdict(true, "write", "standard"),
  "service.discovery.run": verdict(true, "write", "standard"),
  "setting.system.set": verdict(true, "write", "standard"),
  "service.adopt": verdict(true, "write", "standard"),
  "service.monitor.alerts": verdict(true),
  "service.monitor.catalog": verdict(true),
};

const legacy = serviceRoot({ name: "legacy", path: "/opt/legacy", pattern: "{group}/{service}", mode: "watch", monitorDefault: false, ignore: [] });

function sample() {
  return createTestDiscoverySource({
    roots: [serviceRoot(), legacy],
    findings: [
      finding({ id: 1, kind: "world_writable", subject: TEST_ROOT + "/services/web/uploads", severity: "warning" }),
      finding({ id: 2, kind: "external_dep", subject: "web -> /opt/shared/lib", severity: "info" }),
      finding({ id: 3, kind: "owner_mismatch", subject: TEST_ROOT + "/services/api/data", severity: "warning", resolvedAt: 1_765_600_000 }),
      finding({ id: 4, kind: "unregistered", subject: "/opt/legacy/team/stray", severity: "info" }),
    ],
    items: [
      monitorItem({}),
      monitorItem({ path: TEST_ROOT + "/services/shared", name: "shared", rule: "R3", services: ["web", "api"] }),
      monitorItem({ path: TEST_ROOT + "/services/stray", name: "stray", category: "unregistered", rule: "R5", services: [], severity: "warning", mode: 0o777 }),
      monitorItem({ path: "/opt/legacy/team", root: "legacy", name: "team", category: "group", rule: "group", services: [] }),
      monitorItem({ path: "/opt/legacy/team/blog", root: "legacy", group: "team", name: "blog", category: "explained", rule: "R4", services: [], object: "compose/blog" }),
    ],
    objects: [discoveryObject({}), discoveryObject({ key: "compose/shop", name: "shop", rule: "R6", service: "shop", anchors: [] })],
    lastScan: { mode: "full", startedAt: 1_765_000_000, finishedAt: 1_765_000_010, complete: false, entries: 340, findings: 4, error: "", maxDepth: 0, maxEntries: 0, budgetMs: 0 },
    check: { service: "web", status: "warning", checks: [{ name: "port 8080", status: "warning", detail: "not listening" }] },
    pending: {
      mode: "suggest",
      ready: true,
      lastRun: 1_765_000_000,
      items: [
        pendingObject({}),
        pendingObject({ key: "compose/shop", kind: "project", name: "shop", service: "shop", outcome: "registered", image: "", members: ["shop-web-1", "shop-db-1"] }),
        pendingObject({ key: "container/old", name: "old", service: "old", outcome: "registered", status: "gone", missingSince: 1_764_990_000 }),
        pendingObject({ key: "container/tmp", name: "tmp", service: "", outcome: "skipped", reason: "name is excluded" }),
      ],
    },
    run: { mode: "suggest", ready: true, registered: [], refreshed: ["shop"], removed: [], pending: 1, skipped: 1, errors: ["container x: inspect failed"] },
  });
}

describe("发现模型", () => {
  it("地址参数：视图、分类、根；旧分类不认", () => {
    expect(parseMonitorSearch({ view: "roots", state: "x", severity: "warning", category: "external", root: " legacy ", q: " a " })).toEqual({ view: "roots", severity: "warning", root: "legacy", q: "a" });
    expect(parseMonitorSearch({ view: "docker", category: "explained" })).toEqual({ view: "docker", category: "explained" });
    const rows = filterFindings([finding({ id: 1, severity: "info" }), finding({ id: 2, resolvedAt: 5 }), finding({ id: 3 })], {});
    expect(rows.map((f) => f.id)).toEqual([3, 1, 2]);
  });
  it("条目按分类与根过滤、计数；共同覆盖的条目可按任一服务搜到", () => {
    const all = [monitorItem({}), monitorItem({ path: "/opt/legacy/x", root: "legacy", category: "unregistered", services: [] }), monitorItem({ path: TEST_ROOT + "/services/shared", services: ["web", "api"] })];
    expect(categoryCounts(all, undefined)).toMatchObject({ service: 2, unregistered: 1, explained: 0 });
    expect(filterItems(all, { category: "unregistered" }).map((i) => i.path)).toEqual(["/opt/legacy/x"]);
    expect(filterItems(all, { root: "services" }).map((i) => i.path)).toEqual([TEST_ROOT + "/services/shared", TEST_ROOT + "/services/web"]);
    expect(filterItems(all, { q: "api" }).map((i) => i.path)).toEqual([TEST_ROOT + "/services/shared"]);
  });
  it("自动发现：对象键换成收养向导的来源；消失的最先（即将回收），再按待处理、已登记排", () => {
    expect(adoptRefOf("compose/shop")).toEqual({ source: "compose", ref: "shop" });
    expect(adoptRefOf("container/redis")).toEqual({ source: "container", ref: "redis" });
    expect(adoptRefOf("unit/x")).toBeNull();
    const rows = sortPending([pendingObject({ key: "container/a", outcome: "registered", status: "gone" }), pendingObject({ key: "container/b", outcome: "registered" }), pendingObject({ key: "container/c" })]);
    expect(rows.map((o) => o.key)).toEqual(["container/a", "container/c", "container/b"]);
  });
  it("服务根：布局层数、服务目录位置与根配置的校验", () => {
    const roots = [serviceRoot(), serviceRoot({ name: "apps", pattern: "{group}/{service}", builtin: false }), legacy];
    expect(placementProblem(roots, "services", "")).toBeNull();
    expect(placementProblem(roots, "legacy", "team")).toBe("root");
    expect(placementProblem(roots, "apps", "")).toBe("depth");
    expect(placementProblem(roots, "apps", "Team")).toBe("format");
    expect(groupProblem(roots[1] ?? serviceRoot(), "team/x")).toBe("depth");
    expect(serviceDir(roots[1] ?? null, "apps", "team", "web")).toBe(TEST_ROOT + "/apps/team/web");
    expect(serviceDir(null, "services", "", "")).toBe("services/<name>");
    const base = TEST_ROOT;
    expect(rootProblem({ ...draftOf(legacy), path: TEST_ROOT + "/services/x" }, [serviceRoot()], base)).toBe("overlap");
    expect(rootProblem({ ...draftOf(legacy), name: "Legacy" }, [serviceRoot()], base)).toBe("name");
    expect(rootProblem({ ...draftOf(legacy), path: TEST_ROOT + "/.airctl/x" }, [serviceRoot()], base)).toBe("airctl");
    expect(rootProblem(draftOf(legacy), [serviceRoot()], base)).toBeNull();
    expect(rootOfDraft({ ...draftOf(legacy), mode: "managed", name: "apps" }, base).path).toBe(TEST_ROOT + "/apps");
  });
  it("权限位", () => {
    expect(modeText(0o755, true)).toBe("0755 drwxr-xr-x");
    expect(modeText(0o640, false)).toBe("0640 -rw-r-----");
  });
});

describe("发现页", () => {
  it("默认只看未解决的发现；新的发现类别有中文名；统计与扫描信息", async () => {
    const src = sample();
    await renderRoute("/hosts/local/discovery", { discoverySource: src, accessSource: createTestFactSource({ ops: OPS }) });
    const table = await screen.findByRole("table", { name: "发现" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(4));
    expect(within(table).getByText("所有人可写")).toBeTruthy();
    expect(within(table).getByText("未登记的目录")).toBeTruthy();
    expect(within(table).getByText("web -> /opt/shared/lib")).toBeTruthy();
    expect(src.calls).toEqual(["findings open"]);
    expect(screen.getByText("扫描不完整")).toBeTruthy();
  });

  it("含已解决；按严重程度过滤", async () => {
    const src = sample();
    await renderRoute("/hosts/local/discovery?state=all&severity=warning", { discoverySource: src, accessSource: createTestFactSource({ ops: OPS }) });
    const table = await screen.findByRole("table", { name: "发现" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(3));
    expect(within(table).getByText(TEST_ROOT + "/services/api/data")).toBeTruthy();
    expect(within(table).queryByText("web -> /opt/shared/lib")).toBeNull();
  });

  it("目录归属：默认看受管条目，共同覆盖写出全部服务；切到未登记看到无人登记的目录", async () => {
    await renderRoute("/hosts/local/discovery?view=items", { discoverySource: sample(), accessSource: createTestFactSource({ ops: OPS }) });
    const table = await screen.findByRole("table", { name: "目录归属" });
    expect(within(table).getByText(TEST_ROOT + "/services/shared")).toBeTruthy();
    expect(within(table).getByText("2 个服务共同覆盖")).toBeTruthy();
    expect(within(table).queryByText(TEST_ROOT + "/services/stray")).toBeNull();
    const objects = screen.getByRole("table", { name: "运行时对象" });
    expect(within(objects).getByText("compose/shop")).toBeTruthy();
  });

  it("目录归属：未登记分类与根过滤", async () => {
    await renderRoute("/hosts/local/discovery?view=items&category=unregistered", { discoverySource: sample(), accessSource: createTestFactSource({ ops: OPS }) });
    const table = await screen.findByRole("table", { name: "目录归属" });
    expect(within(table).getByText(TEST_ROOT + "/services/stray")).toBeTruthy();
    expect(within(table).getByText("0777 drwxrwxrwx")).toBeTruthy();
    expect(within(table).getByText("无人登记")).toBeTruthy();
  });

  it("立即扫描与检查服务", async () => {
    const src = sample();
    await renderRoute("/hosts/local/discovery", { discoverySource: src, accessSource: createTestFactSource({ ops: OPS }) });
    await userEvent.click(await screen.findByRole("button", { name: "立即扫描" }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(src.calls).toContain("scan"));
    expect(src.scans).toEqual([managedScope()]);
    await userEvent.type(screen.getByLabelText("服务名"), "web");
    await userEvent.click(screen.getByRole("button", { name: "检查" }));
    expect(await screen.findByText("not listening")).toBeTruthy();
    expect(screen.getByText("有警告")).toBeTruthy();
  });
});

describe("Docker 自动发现", () => {
  it("列出发现的对象与处理结果：未登记的可收编，已自动登记的可接管，消失的不能操作", async () => {
    await renderRoute("/hosts/local/discovery?view=docker", { discoverySource: sample(), accessSource: createTestFactSource({ ops: OPS }) });
    const table = await screen.findByRole("table", { name: "发现的 Docker 对象" });
    const row = (key: string) => {
      const cell = within(table).getByText(key).closest("tr");
      if (!cell) throw new Error("no row " + key);
      return within(cell);
    };
    expect(row("container/grafana").getByRole("link", { name: /收编/ }).getAttribute("href")).toContain("source=container");
    expect(row("compose/shop").getByRole("link", { name: /接管/ }).getAttribute("href")).toContain("target=shop");
    expect(row("container/old").getByText("对象已消失")).toBeTruthy();
    expect(row("container/old").queryByRole("link", { name: /收编|接管/ })).toBeNull();
    expect(row("container/old").queryByRole("button", { name: /忽略/ })).toBeNull();
    expect(row("container/tmp").getByText("name is excluded")).toBeTruthy();
    expect(screen.getByText("Docker 引擎已答复")).toBeTruthy();
  });

  it("忽略与立即发现：调后端、显示结果与错误", async () => {
    const src = sample();
    await renderRoute("/hosts/local/discovery?view=docker", { discoverySource: src, accessSource: createTestFactSource({ ops: OPS }) });
    const table = await screen.findByRole("table", { name: "发现的 Docker 对象" });
    const tr = within(table).getByText("container/grafana").closest("tr");
    if (!tr) throw new Error("no row");
    await userEvent.click(within(tr).getByRole("button", { name: /忽略/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(src.calls).toContain("ignore container/grafana"));
    await userEvent.click(screen.getByRole("button", { name: /立即发现/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(src.calls).toContain("run"));
    expect(await screen.findByText("登记 0 · 刷新 1 · 回收 0 · 待处理 1 · 跳过 1")).toBeTruthy();
    expect(screen.getByText("container x: inspect failed")).toBeTruthy();
  });

  it("模式：选中后经系统设置写 discovery.docker.mode", async () => {
    const settingSource = createTestSettingSource({ systemValues: { "discovery.docker.mode": "suggest" } });
    const writes: [string, unknown][] = [];
    const setSystem = settingSource.setSystem;
    settingSource.setSystem = (key, value) => {
      writes.push([key, value]);
      return setSystem(key, value);
    };
    await renderRoute("/hosts/local/discovery?view=docker", { discoverySource: sample(), settingSource, accessSource: createTestFactSource({ ops: OPS }) });
    const group = await screen.findByRole("radiogroup", { name: "自动发现模式" });
    await waitFor(() => expect(within(group).getByRole("radio", { name: "仅建议" }).getAttribute("aria-checked")).toBe("true"));
    await userEvent.click(within(group).getByRole("radio", { name: "自动登记" }));
    await userEvent.click(screen.getByRole("button", { name: /应用模式/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(writes).toEqual([["discovery.docker.mode", "auto"]]));
    expect(screen.getByRole("link", { name: /稳定窗口、排除名称等更多设置/ }).getAttribute("href")).toContain("/settings/operations");
  });
});

describe("服务根", () => {
  it("内建根只读位置与布局；新增观察根并保存", async () => {
    const src = sample();
    const svcSrc = createTestServicesSource({ roots: [serviceRoot(), legacy] });
    await renderRoute("/hosts/local/discovery?view=roots", { discoverySource: src, servicesSource: svcSrc, accessSource: createTestFactSource({ ops: OPS }) });
    const builtin = await screen.findByRole("article", { name: /services/ });
    expect(within(builtin).getByText("内建")).toBeTruthy();
    expect(within(builtin).queryByRole("textbox", { name: "名字" })).toBeNull();
    const save = screen.getByRole("button", { name: /^保存/ });
    expect(save.getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: /新增服务根/ }));
    const cards = screen.getAllByRole("article");
    const fresh = cards[cards.length - 1];
    if (!fresh) throw new Error("no new root");
    await userEvent.type(within(fresh).getByRole("textbox", { name: "名字" }), "extra");
    await userEvent.click(screen.getByRole("button", { name: /^保存/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(svcSrc.saved).toHaveLength(1));
    expect(svcSrc.saved[0]?.map((r) => [r.name, r.mode, r.path])).toEqual([["services", "managed", TEST_ROOT + "/services"], ["legacy", "watch", "/opt/legacy"], ["extra", "managed", TEST_ROOT + "/extra"]]);
  });
});

describe("默认服务根", () => {
  it("默认根由后端标记决定（不认固定根名）：受管根里默认根在最前；改默认只动 default 标记；观察根不能设为默认", () => {
    const apps = serviceRoot({ name: "apps", default: true, builtin: false });
    const roots = [serviceRoot({ default: false }), legacy, apps];
    expect(defaultHome(roots)).toBe("apps");
    expect(defaultHome(null)).toBe("");
    expect(managedRoots(roots).map((r) => r.name)).toEqual(["apps", "services"]);
    expect(withDefault(roots, "services").map((r) => [r.name, r.default])).toEqual([["services", true], ["legacy", false], ["apps", false]]);
    expect(withDefault(roots, "legacy")).toEqual(roots);
    expect(rootProblem({ ...draftOf(apps), mode: "watch", path: "/srv/apps" }, [serviceRoot()], TEST_ROOT, true)).toBe("defaultWatch");
    expect(rootOfDraft(draftOf(apps), TEST_ROOT, { builtin: false, default: true })).toMatchObject({ name: "apps", default: true, builtin: false, path: TEST_ROOT + "/apps" });
  });
  it("看不到根列表的人：默认根占位不写 home，预览用“默认根”", () => {
    expect(placementProblem([defaultOnly], defaultHome([defaultOnly]), "")).toBeNull();
    expect(serviceDir(defaultOnly, "", "", "web", "<默认根>")).toBe("<默认根>/web");
  });
});

describe("指标采集与告警模型", () => {
  const catalog = monitorCatalog();
  it("采集配置的生效值：空用系统默认，间隔不快于下限、不慢于上限", () => {
    expect(effectiveCollect({ ...emptyCollect(), enabled: true }, catalog)).toEqual({ enabled: true, intervalSeconds: 60, metrics: ["cpu", "memory", "restarts", "up"], retentionDays: 7 });
    expect(effectiveCollect({ enabled: true, intervalSeconds: 3, metrics: ["pids"], retentionDays: 400 }, catalog)).toMatchObject({ intervalSeconds: 10, metrics: ["pids"], retentionDays: 90 });
  });
  it("采集配置与告警规则的即时校验", () => {
    expect(collectProblem({ ...emptyCollect(), intervalSeconds: 4000 }, catalog)).toBe("interval");
    expect(collectProblem({ ...emptyCollect(), retentionDays: Number.NaN }, catalog)).toBe("retention");
    expect(collectProblem({ ...emptyCollect(), metrics: ["cpu", "cpu"] }, catalog)).toBe("metric");
    expect(collectProblem({ ...emptyCollect(), metrics: ["gpu"] }, catalog)).toBe("metric");
    expect(collectProblem({ ...emptyCollect(), metrics: ["gpu"] }, null)).toBeNull();
    const ok = { metric: "cpu", op: ">", threshold: 0.9, forSeconds: 300 };
    expect(alertsProblem([ok], catalog)).toBeNull();
    expect(alertsProblem([ok, { ...ok, op: ">=" }], catalog)).toEqual({ index: 1, problem: "op" });
    expect(alertsProblem([{ ...ok, threshold: Number.NaN }], catalog)).toEqual({ index: 0, problem: "threshold" });
    expect(alertsProblem([{ ...ok, forSeconds: 90000 }], catalog)).toEqual({ index: 0, problem: "for" });
    expect(alertsProblem([{ ...ok, metric: "gpu" }], catalog)).toEqual({ index: 0, problem: "metric" });
    expect(alertsProblem(Array.from({ length: 17 }, () => ok), catalog)).toEqual({ index: 16, problem: "count" });
  });
  it("规则文字与线格式：持续 0 秒不写 for，与后端 Alert.String 一致", () => {
    expect(ruleText({ metric: "cpu", op: ">", threshold: 0.9, forSeconds: 300 })).toBe("cpu > 0.9 for 300s");
    expect(ruleText({ metric: "up", op: "<", threshold: 1, forSeconds: 0 })).toBe("up < 1");
    expect(wireRule({ metric: "up", op: "<", threshold: 1, forSeconds: 0 })).toEqual({ metric: "up", op: "<", threshold: 1 });
    expect(toRule({ metric: "cpu", op: ">", threshold: 2 })).toEqual({ metric: "cpu", op: ">", threshold: 2, forSeconds: 0 });
  });
  it("一个时间范围拆成 gauge（avg）与 counter（rate）两条查询，回答按目录顺序合并", () => {
    const qs = seriesQueries(["restarts", "memory", "cpu", "net_rx"], catalog.metrics, "6h");
    expect(qs).toEqual([
      { metrics: ["cpu", "memory"], lastSeconds: 21600, stepSeconds: 180, agg: "avg" },
      { metrics: ["net_rx", "restarts"], lastSeconds: 21600, stepSeconds: 180, agg: "rate" },
    ]);
    expect(seriesQueries(["up"], catalog.metrics, "1h")).toHaveLength(1);
    const merged = mergeSeries([{ since: 0, until: 1, series: [{ metric: "restarts", unit: "count", points: [] }] }, { since: 0, until: 1, series: [{ metric: "cpu", unit: "cores", points: [] }] }], catalog.metrics);
    expect(merged.map((x) => x.metric)).toEqual(["cpu", "restarts"]);
    expect([valueKind("cores", false), valueKind("bytes", true), valueKind("count", true), valueKind("bool", false)]).toEqual(["percent", "bytesRate", "countRate", "bool"]);
  });
  it("扫描范围：受管根默认、全部是完整扫描、自定义只带选了的；路径必须干净", () => {
    const custom = { roots: ["legacy"], runtimes: ["docker"], path: "" };
    expect(scanScopeOf("managed", custom)).toEqual(managedScope());
    expect(scanScopeOf("all", custom)).toMatchObject({ all: true, roots: [] });
    expect(scanScopeOf("custom", custom)).toEqual({ all: false, roots: ["legacy"], runtimes: ["docker"], path: "" });
    expect(scopeProblem("custom", { ...managedScope(), path: "srv" })).toBe("path");
    expect(scopeProblem("custom", { ...managedScope(), path: "/srv/../etc" })).toBe("path");
    expect(scopeProblem("custom", { ...managedScope(), path: "/srv/apps" })).toBeNull();
    const a = { service: "web", rule: { metric: "cpu", op: ">", threshold: 1, forSeconds: 0 }, measure: 2, since: 20 };
    expect(sortAlerts([a, { ...a, service: "api", since: 10 }]).map((x) => x.service)).toEqual(["api", "web"]);
  });
});

describe("按范围扫描、告警视图与默认根", () => {
  it("自定义范围：选根与运行时后扫描；全部是完整扫描", async () => {
    const src = sample();
    await renderRoute("/hosts/local/discovery", { discoverySource: src, accessSource: createTestFactSource({ ops: OPS }) });
    const panel = await screen.findByRole("region", { name: "按范围扫描" });
    await userEvent.click(within(panel).getByRole("radio", { name: "自定义" }));
    await userEvent.click(within(panel).getByRole("checkbox", { name: /legacy/ }));
    await userEvent.click(within(panel).getByRole("checkbox", { name: "docker" }));
    await userEvent.click(within(panel).getByRole("button", { name: /开始扫描/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(src.scans).toEqual([{ all: false, roots: ["legacy"], runtimes: ["docker"], path: "" }]));
    await userEvent.click(within(panel).getByRole("radio", { name: "全部" }));
    await userEvent.click(within(panel).getByRole("button", { name: /开始扫描/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(src.scans[1]).toMatchObject({ all: true }));
  });
  it("告警视图列出正在触发的规则，服务链到它的资源页", async () => {
    const src = createTestServiceAlertsSource({ alerts: [{ service: "web", rule: { metric: "cpu", op: ">", threshold: 0.9, forSeconds: 300 }, measure: 1.25, since: 1_765_000_000 }] });
    await renderRoute("/hosts/local/alerts", { serviceAlertsSource: src, accessSource: createTestFactSource({ ops: OPS }) });
    const table = await screen.findByRole("table", { name: "告警" });
    expect(within(table).getByText("cpu > 0.9 for 300s")).toBeTruthy();
    expect(within(table).getByRole("link", { name: /web/ }).getAttribute("href")).toBe("/hosts/local/services/web/metrics");
  });
  it("Docker 发现写出对象所在的服务根与来源；不在任何根里的照样列出", async () => {
    const src = createTestDiscoverySource({ pending: { items: [pendingObject({ roots: ["services"] }), pendingObject({ key: "container/x", name: "x", service: "x" })] } });
    await renderRoute("/hosts/local/discovery?view=docker", { discoverySource: src, accessSource: createTestFactSource({ ops: OPS }) });
    const table = await screen.findByRole("table", { name: /对象/ });
    expect(within(table).getAllByText("services").length).toBeGreaterThan(0);
    expect(within(table).getByText("不在任何服务根里")).toBeTruthy();
    expect(within(table).getAllByText(/docker · grafana/).length).toBe(2);
  });
  it("把新的受管根设为默认：默认根不能移除，保存时只有它是默认", async () => {
    const src = sample();
    const svcSrc = createTestServicesSource({ roots: [serviceRoot(), legacy] });
    await renderRoute("/hosts/local/discovery?view=roots", { discoverySource: src, servicesSource: svcSrc, accessSource: createTestFactSource({ ops: OPS }) });
    const builtin = await screen.findByRole("article", { name: /services/ });
    expect(within(builtin).getByText("默认")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /新增服务根/ }));
    const cards = screen.getAllByRole("article");
    const fresh = cards[cards.length - 1];
    if (!fresh) throw new Error("no new root");
    await userEvent.type(within(fresh).getByRole("textbox", { name: "名字" }), "apps");
    await userEvent.click(within(fresh).getByRole("button", { name: /设为默认/ }));
    expect(within(fresh).getAllByRole("button", { name: /^移除/ })[0]?.getAttribute("aria-disabled")).toBe("true");
    expect(within(builtin).queryByText("默认")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /^保存/ }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(svcSrc.saved).toHaveLength(1));
    expect(svcSrc.saved[0]?.map((r) => [r.name, r.default, r.builtin])).toEqual([["services", false, true], ["legacy", false, false], ["apps", true, false]]);
  });
});

describe("发现模块空间拓扑视图与深链", () => {
  it("parseMonitorSearch 解析 view=topology 与 focus 参数", () => {
    expect(parseMonitorSearch({ view: "topology", focus: " node:hub-1 " })).toEqual({
      view: "topology",
      focus: "node:hub-1",
    });
  });

  it("路由进入 /hosts/local/discovery?view=topology&focus=node:hub-1 时切换至拓扑画布", async () => {
    await renderRoute("/hosts/local/discovery?view=topology&focus=node:hub-1", {
      discoverySource: sample(),
      accessSource: createTestFactSource({ ops: OPS }),
      settingSource: createTestSettingSource(),
    });
    const tab = await screen.findByRole("link", { name: "空间拓扑" });
    expect(tab).toHaveAttribute("aria-current", "page");
  });
});
