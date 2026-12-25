import { describe, expect, it } from "vitest";
import { matchKey, queryKeys, queryMatchers } from "./keys";

const q = (queryKey: readonly unknown[]) => ({ queryKey });

describe("queryKeys 工厂与匹配器", () => {
  it("宿主机域 key 绑定节点，null 归一为本机 local", () => {
    expect(queryKeys.host.services.list(null)).toEqual(["host", "local", "services", "list"]);
    expect(queryKeys.host.services.detail("edge-a", "web")).toEqual(["host", "edge-a", "services", "detail", "web"]);
  });

  it("服务详情 key 与实际缓存层级一致（services/detail/<name>），修复旧 serviceDetail 漂移", () => {
    expect(queryKeys.host.services.unit(null, "web").slice(0, 5)).toEqual(queryKeys.host.services.detail(null, "web"));
    expect(queryKeys.hub.fleet.telemetrySeries("n1", 15).slice(0, 4)).toEqual(queryKeys.hub.fleet.detail("n1"));
  });

  it("节点目录与节点名录是不同的缓存条目", () => {
    expect(queryKeys.hub.fleet.directory).not.toEqual(queryKeys.hub.fleet.list);
  });

  it("匹配器按域与子资源精准命中", () => {
    expect(queryMatchers.hostServiceLists(q(queryKeys.host.services.list(null)))).toBe(true);
    expect(queryMatchers.hostServiceLists(q(queryKeys.host.services.detail(null, "web")))).toBe(false);
    expect(queryMatchers.hostServiceDetail("web")(q(queryKeys.host.services.unit("edge-a", "web")))).toBe(true);
    expect(queryMatchers.hostServiceDetail("web")(q(queryKeys.host.services.detail(null, "api")))).toBe(false);
    expect(queryMatchers.hostRuntimes(q(queryKeys.host.services.list(null)))).toBe(false);
    expect(queryMatchers.hubDomain("nodes")(q(queryKeys.host.runtimes.list(null)))).toBe(false);
    expect(matchKey(queryKeys.hub.fleet.all)(q(queryKeys.hub.fleet.directory))).toBe(true);
  });

  it("大盘刷新匹配器覆盖宿主机大盘服务（旧实现漏掉）", () => {
    expect(queryMatchers.dashboardRefresh(q(queryKeys.host.dashboard.services(null)))).toBe(true);
    expect(queryMatchers.dashboardRefresh(q(queryKeys.hub.dashboard.nodes))).toBe(true);
    expect(queryMatchers.dashboardRefresh(q(queryKeys.hub.fleet.dashboardSeries(15, "a")))).toBe(true);
    expect(queryMatchers.dashboardRefresh(q(queryKeys.host.services.list(null)))).toBe(false);
  });
});
