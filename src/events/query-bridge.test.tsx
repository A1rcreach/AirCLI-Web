import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider, type QueryKey } from "@tanstack/react-query";
import { EventStreamContext } from "./events-context";
import { EventQueryBridge } from "./query-bridge";
import { createTestEventStream } from "./testing";
import { queryKeys } from "../api/keys";

/** 缓存中预置的全部查询：覆盖宿主机域（本机 + 远端节点）与控制面各域。 */
const SEEDED: readonly QueryKey[] = [
  queryKeys.host.services.list(null),
  queryKeys.host.services.list("edge-a"),
  queryKeys.host.services.candidates(null),
  queryKeys.host.services.templates(null),
  queryKeys.host.services.detail(null, "web"),
  queryKeys.host.services.unit(null, "web"),
  queryKeys.host.services.composeHistory(null, "web"),
  queryKeys.host.services.detail(null, "api"),
  queryKeys.host.services.unit("edge-a", "api"),
  queryKeys.host.runtimes.list(null),
  queryKeys.host.runtimes.engine(null),
  queryKeys.host.runtimes.inventory(null),
  queryKeys.host.monitoring.items(null),
  queryKeys.host.monitoring.findings(null, true),
  queryKeys.host.monitoring.alerts(null),
  queryKeys.host.monitoring.pending(null),
  queryKeys.host.dashboard.services(null),
  queryKeys.hub.overview.health,
  queryKeys.hub.dashboard.nodes,
  queryKeys.hub.dashboard.certs,
  queryKeys.hub.dashboard.findings,
  queryKeys.hub.dashboard.audit,
  queryKeys.hub.nodes.list,
  queryKeys.hub.nodes.directory,
  queryKeys.hub.certs.list,
  queryKeys.hub.sites.list,
  queryKeys.hub.identity.accounts,
  queryKeys.hub.sso.accounts,
  queryKeys.hub.jit.grants("edge-a"),
  queryKeys.hub.audit.verify("authz"),
  queryKeys.hub.system.config,
  queryKeys.hub.session.list("self"),
];

function setup() {
  const stream = createTestEventStream();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  for (const key of SEEDED) qc.setQueryData(key, { seeded: true });
  render(
    <QueryClientProvider client={qc}>
      <EventStreamContext.Provider value={stream}>
        <EventQueryBridge />
      </EventStreamContext.Provider>
    </QueryClientProvider>,
  );
  const invalidated = () =>
    SEEDED.filter((key) => qc.getQueryState(key)?.isInvalidated).map((key) => JSON.stringify(key));
  return { stream, qc, invalidated };
}

const keys = (...ks: QueryKey[]) => ks.map((k) => JSON.stringify(k));

describe("EventQueryBridge 精准失效", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("service.* 事件合并为一次失效，只命中服务清单、对应服务详情、大盘服务与总览", () => {
    const { stream, qc, invalidated } = setup();
    const spy = vi.spyOn(qc, "invalidateQueries");
    stream.emit({ kind: "service.phase_changed", subject: "web" });
    stream.emit({ kind: "service.phase_changed", subject: "web" });
    stream.emit({ kind: "service.drifted", subject: "web" });
    expect(spy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);
    // 4 个 bucket 各合并一次：清单、web 详情、大盘服务、总览
    expect(spy).toHaveBeenCalledTimes(4);
    expect(invalidated()).toEqual(
      keys(
        queryKeys.host.services.list(null),
        queryKeys.host.services.list("edge-a"),
        queryKeys.host.services.candidates(null),
        queryKeys.host.services.templates(null),
        queryKeys.host.services.detail(null, "web"),
        queryKeys.host.services.unit(null, "web"),
        queryKeys.host.services.composeHistory(null, "web"),
        queryKeys.host.dashboard.services(null),
        queryKeys.hub.overview.health,
      ),
    );
  });

  it("monitor.* 只失效巡检域、大盘巡检卡片与总览，不误伤其他宿主机缓存", () => {
    const { stream, invalidated } = setup();
    stream.emit({ kind: "monitor.finding_raised", subject: "web" });
    vi.advanceTimersByTime(250);
    expect(invalidated()).toEqual(
      keys(
        queryKeys.host.monitoring.items(null),
        queryKeys.host.monitoring.findings(null, true),
        queryKeys.host.monitoring.alerts(null),
        queryKeys.host.monitoring.pending(null),
        queryKeys.hub.overview.health,
        queryKeys.hub.dashboard.findings,
      ),
    );
  });

  it("runtime.* 与 host.runtime_changed 只失效运行时域", () => {
    const { stream, invalidated } = setup();
    stream.emit({ kind: "runtime.object_changed", subject: "docker" });
    stream.emit({ kind: "host.runtime_changed", subject: "docker" });
    vi.advanceTimersByTime(250);
    expect(invalidated()).toEqual(
      keys(queryKeys.host.runtimes.list(null), queryKeys.host.runtimes.engine(null), queryKeys.host.runtimes.inventory(null)),
    );
  });

  it("discovery.* 只失效待确认对象与服务候选", () => {
    const { stream, invalidated } = setup();
    stream.emit({ kind: "discovery.changed", subject: "" });
    vi.advanceTimersByTime(250);
    expect(invalidated()).toEqual(keys(queryKeys.host.services.candidates(null), queryKeys.host.monitoring.pending(null)));
  });

  it("cert.* / gateway.* / node.* 只失效对应控制面域及其大盘卡片", () => {
    const { stream, invalidated } = setup();
    stream.emit({ kind: "cert.expiring", subject: "site" });
    vi.advanceTimersByTime(250);
    expect(invalidated()).toEqual(keys(queryKeys.hub.overview.health, queryKeys.hub.dashboard.certs, queryKeys.hub.certs.list));
  });

  it("未登记的事件不触发任何失效", () => {
    const { stream, qc, invalidated } = setup();
    const spy = vi.spyOn(qc, "invalidateQueries");
    stream.emit({ kind: "notify.drafted", subject: "x" });
    stream.emit({ kind: "secret.rotated", subject: "x" });
    vi.advanceTimersByTime(500);
    expect(spy).not.toHaveBeenCalled();
    expect(invalidated()).toEqual([]);
  });

  it("SSE 从 reconnecting 变为 live 时补偿刷新活跃查询", () => {
    const stream = createTestEventStream();
    stream.setStatus("reconnecting");
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");
    render(
      <QueryClientProvider client={qc}>
        <EventStreamContext.Provider value={stream}>
          <EventQueryBridge />
        </EventStreamContext.Provider>
      </QueryClientProvider>,
    );
    act(() => {
      stream.setStatus("live");
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ refetchType: "active" });
  });
});
