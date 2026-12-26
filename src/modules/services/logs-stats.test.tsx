import { afterEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { SERVICE_TEST_EXT_WRITES as EXT_WRITES, SERVICE_TEST_READS as READS, SERVICE_TEST_WRITES as WRITES } from "../../testing/service-fixtures";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSettingSource } from "../../settings/testing";
import { createTestServiceAlertsSource, monitorCatalog } from "../service-alerts/testing";
import {
  capabilitiesFor,
  containerService,
  createTestServicesSource,
  sampleServiceFleet as fleet,
  service,
} from "./testing";

const setWidth = (w: number) => Object.defineProperty(window, "innerWidth", { configurable: true, value: w });
afterEach(() => setWidth(1024));

describe("服务页：日志与资源", () => {
  it("日志工具栏：高频范围直出、显示选项收纳、/ 与 f 快捷键以及 Docker 就近清空日志", async () => {
    setWidth(1440);
    const servicesSource = createTestServicesSource({
      services: [containerService({ name: "grafana-c" })],
      log: [{ at: 1_766_000_000, text: "INFO ready" }],
    });
    await renderRoute("/hosts/local/services/grafana-c/logs", {
      servicesSource,
      accessSource: createTestFactSource({ ops: { ...READS, ...WRITES, ...EXT_WRITES } }),
    });
    const toolbar = await screen.findByRole("toolbar", { name: "日志工具条" });
    expect(within(toolbar).getByRole("button", { name: "更多范围" })).toBeTruthy();
    await userEvent.click(within(toolbar).getByRole("button", { name: "显示选项" }));
    expect(screen.getByRole("menuitemcheckbox", { name: "时间" })).toBeTruthy();
    expect(screen.getByRole("menuitemcheckbox", { name: "折行" })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    // / 聚焦搜索框，f 切换跟随
    await userEvent.keyboard("/");
    expect(document.activeElement).toBe(within(toolbar).getByRole("searchbox", { name: "搜索日志（正则）" }));
    (document.activeElement as HTMLElement).blur();
    expect(within(toolbar).getByRole("button", { name: "跟随中" })).toBeTruthy();
    await userEvent.keyboard("f");
    expect(within(toolbar).getByRole("button", { name: "跟随" })).toBeTruthy();
    // Docker 容器日志页就近提供清空日志入口（带确认）
    await userEvent.click(within(toolbar).getByRole("button", { name: "清空日志" }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toContain("ext logs.clear grafana-c"));
  });

  it("日志：第一页按 service.logs_tail 读最后 N 行，之后带游标跟随；正则过滤", async () => {
    const log = Array.from({ length: 30 }, (_, i) => ({ at: (1_766_000_000 + i), text: (i % 3 ? "GET /ok " : "ERROR boom ") + i }));
    const servicesSource = createTestServicesSource({ services: fleet(), log });
    const settingSource = createTestSettingSource({ values: { "service.logs_tail": "100" } });
    await renderRoute("/hosts/local/services/web/logs", { servicesSource, settingSource, accessSource: createTestFactSource({ ops: READS }) });
    const region = await screen.findByRole("log", { name: "日志" });
    await within(region).findByText("GET /ok 29");
    expect(servicesSource.logQueries[0]).toBe("web tail=100");
    servicesSource.log.push({ at: 1_766_000_100, text: "GET /new line" });
    await within(region).findByText("GET /new line", {}, { timeout: 3000 });
    expect(servicesSource.logQueries).toContain("web cursor=30");
    await userEvent.type(screen.getByRole("searchbox", { name: "搜索日志（正则）" }), "ERROR");
    expect(within(region).queryByText("GET /ok 29")).toBeNull();
    expect(within(region).getAllByText("ERROR").length).toBeGreaterThan(0);
  });

  it("日志深链 ?since= 从那一刻读起", async () => {
    const log = Array.from({ length: 30 }, (_, i) => ({ at: (1_766_000_000 + i), text: "line " + i }));
    const servicesSource = createTestServicesSource({ services: fleet(), log });
    await renderRoute("/hosts/local/services/web/logs?since=1766000025", { servicesSource, accessSource: createTestFactSource({ ops: READS }) });
    const region = await screen.findByRole("log", { name: "日志" });
    await within(region).findByText("line 25");
    expect(within(region).queryByText("line 24")).toBeNull();
    expect(servicesSource.logQueries[0]).toBe("web since");
  });

  it("资源：不支持采样时写后端原因；支持时显示 CPU 与内存", async () => {
    const noStats = service({ name: "timer", capabilities: capabilitiesFor("running", { stats: false }) });
    const { unmount } = await renderRoute("/hosts/local/services/timer/metrics", { servicesSource: createTestServicesSource({ services: [noStats] }), accessSource: createTestFactSource({ ops: READS }) });
    expect(await screen.findByText("这个服务没有资源统计")).toBeTruthy();
    expect(screen.getByText("资源采样只适用于 .service 单元")).toBeTruthy();
    unmount();
    await renderRoute("/hosts/local/services/web/metrics", { servicesSource: createTestServicesSource({ services: fleet() }), accessSource: createTestFactSource({ ops: READS }) });
    const mem = await screen.findByRole("region", { name: "内存" });
    expect(await within(mem).findByText("64 MiB")).toBeTruthy();
    expect(within(mem).getByText("上限 512 MiB")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "网络" })).getByText("运行时没有记录这项计数。")).toBeTruthy();
  });

  it("资源：开启采集的服务按时间范围读统一查询层（gauge 平均、counter 速率），列出它正在触发的告警", async () => {
    const at = 1_766_000_000;
    const serviceAlertsSource = createTestServiceAlertsSource({
      catalog: monitorCatalog(),
      series: [
        { metric: "cpu", unit: "cores", points: [{ at: at - 60, value: 0.25 }, { at, value: 0.5 }] },
        { metric: "restarts", unit: "count", points: [{ at, value: 0.05 }] },
      ],
      alerts: [{ service: "web", rule: { metric: "cpu", op: ">", threshold: 0.4, forSeconds: 60 }, measure: 0.5, since: at - 120 }, { service: "api", rule: { metric: "up", op: "<", threshold: 1, forSeconds: 0 }, measure: 0, since: at }],
    });
    const servicesSource = createTestServicesSource({ services: fleet(), details: { web: { monitor: { enabled: true, paths: [], externalDeps: [], collect: { enabled: true, intervalSeconds: 30, metrics: ["cpu", "restarts"], retentionDays: 0 }, alerts: [] } } } });
    const ops = { ...READS, "service.monitor.query": verdict(true), "service.monitor.catalog": verdict(true), "service.monitor.alerts": verdict(true) };
    await renderRoute("/hosts/local/services/web/metrics", { servicesSource, serviceAlertsSource, accessSource: createTestFactSource({ ops }) });
    const section = await screen.findByRole("region", { name: "采集时序" });
    expect(await within(section).findByText("50%")).toBeTruthy();
    expect(within(section).getByText("3 次/分")).toBeTruthy();
    expect(within(section).getByText("每 30 秒采集一次，经统一查询层读出（告警评估读同一份序列）。")).toBeTruthy();
    const firing = within(section).getByRole("list", { name: "正在触发的告警" });
    expect(within(firing).getAllByRole("alert").map((li) => li.textContent)).toEqual([expect.stringContaining("cpu > 0.4 for 60s")]);
    expect(serviceAlertsSource.queries.map((q) => [q.metrics, q.agg, q.lastSeconds, q.stepSeconds])).toEqual([[["cpu"], "avg", 3600, 30], [["restarts"], "rate", 3600, 30]]);
    await userEvent.click(within(section).getByRole("radio", { name: "24h" }));
    await waitFor(() => expect(serviceAlertsSource.queries.slice(2).map((q) => [q.lastSeconds, q.stepSeconds])).toEqual([[86400, 600], [86400, 600]]));
  });

  it("资源：未开启采集时不请求时序；不是管理员时说明只有管理员能读", async () => {
    const serviceAlertsSource = createTestServiceAlertsSource();
    const { unmount } = await renderRoute("/hosts/local/services/web/metrics", { servicesSource: createTestServicesSource({ services: fleet() }), serviceAlertsSource, accessSource: createTestFactSource({ ops: { ...READS, "service.monitor.query": verdict(true) } }) });
    expect(await screen.findByText(/未开启指标采集/)).toBeTruthy();
    expect(serviceAlertsSource.queries).toEqual([]);
    unmount();
    const collecting = createTestServicesSource({ services: fleet(), details: { web: { monitor: { enabled: true, paths: [], externalDeps: [], collect: { enabled: true, intervalSeconds: 0, metrics: [], retentionDays: 0 }, alerts: [] } } } });
    await renderRoute("/hosts/local/services/web/metrics", { servicesSource: collecting, serviceAlertsSource, accessSource: createTestFactSource({ ops: { ...READS, "service.monitor.query": verdict(false, "read", "none", "no-rule") } }) });
    expect(await screen.findByText("只有管理员能读采集的时序。")).toBeTruthy();
    expect(serviceAlertsSource.queries).toEqual([]);
  });
});
