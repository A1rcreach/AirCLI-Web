import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EventStreamContext } from "./events-context";
import { EventQueryBridge } from "./query-bridge";
import { createTestEventStream } from "./testing";

describe("EventQueryBridge", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("coalesces burst service events within 250ms and scopes detail invalidation by subject", () => {
    const stream = createTestEventStream();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

    render(
      <QueryClientProvider client={qc}>
        <EventStreamContext.Provider value={stream}>
          <EventQueryBridge />
        </EventStreamContext.Provider>
      </QueryClientProvider>,
    );

    stream.emit({ kind: "service.phase", subject: "web" });
    stream.emit({ kind: "service.phase", subject: "web" });
    stream.emit({ kind: "service.health", subject: "web" });

    expect(invalidateSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(250);

    // 3 buckets coalesced once each: services:list, services:detail:web, overview
    expect(invalidateSpy).toHaveBeenCalledTimes(3);

    const detailCall = invalidateSpy.mock.calls.find((c) => {
      const arg = c[0] as { predicate?: (q: { queryKey: readonly unknown[] }) => boolean };
      return arg?.predicate?.({ queryKey: ["host", "local", "services", "detail", "web"] }) === true;
    });
    expect(detailCall).toBeDefined();

    // predicate must NOT match another service's detail query
    const pred = (detailCall?.[0] as { predicate: (q: { queryKey: readonly unknown[] }) => boolean }).predicate;
    expect(pred({ queryKey: ["host", "local", "services", "detail", "api"] })).toBe(false);
  });

  it("invalidates active queries when SSE transitions from reconnecting to live", () => {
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
