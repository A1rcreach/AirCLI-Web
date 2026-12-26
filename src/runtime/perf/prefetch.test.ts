import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IntentPrefetcher, isSaveDataEnabled, PrefetchRegistry } from "./prefetch";

describe("IntentPrefetcher 悬停/聚焦路由数据预取", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("短延迟防误触：悬停/聚焦未满 delayMs 即离开时取消预取，驻留满 delayMs 才触发", () => {
    const registry = new PrefetchRegistry();
    const prefetch = vi.fn();
    const prefetcher = new IntentPrefetcher({
      key: "host:tokyo-1",
      prefetch,
      delayMs: 65,
      registry,
      nav: { connection: { saveData: false } },
    });

    // 快速扫过（40ms 后离开）不触发
    prefetcher.schedule();
    vi.advanceTimersByTime(40);
    prefetcher.cancel();
    vi.advanceTimersByTime(100);
    expect(prefetch).not.toHaveBeenCalled();

    // 真实驻留超过 65ms 触发一次
    prefetcher.schedule();
    vi.advanceTimersByTime(65);
    expect(prefetch).toHaveBeenCalledTimes(1);
  });

  it("去重窗口内重复悬停不重复触发，冷却过期后可再次预取", () => {
    let now = 1_000;
    const registry = new PrefetchRegistry();
    const prefetch = vi.fn();
    const prefetcher = new IntentPrefetcher({
      key: "nav:/hosts/local/services",
      prefetch,
      delayMs: 50,
      dedupeWindowMs: 30_000,
      registry,
      now: () => now,
      nav: { connection: { saveData: false } },
    });

    prefetcher.schedule();
    vi.advanceTimersByTime(50);
    expect(prefetch).toHaveBeenCalledTimes(1);

    // 冷却窗口内（10s 后）再次悬停被去重跳过
    now += 10_000;
    prefetcher.schedule();
    vi.advanceTimersByTime(50);
    expect(prefetch).toHaveBeenCalledTimes(1);

    // 超过 30s 冷却窗口后再次触发
    now += 25_000;
    prefetcher.schedule();
    vi.advanceTimersByTime(50);
    expect(prefetch).toHaveBeenCalledTimes(2);
  });

  it("在途异步预取未完成时不并发重复发起", async () => {
    let resolveTask!: () => void;
    const registry = new PrefetchRegistry();
    const prefetch = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveTask = resolve;
        }),
    );

    const prefetcher = new IntentPrefetcher({
      key: "host:edge-2",
      prefetch,
      delayMs: 0,
      dedupeWindowMs: 0,
      registry,
      nav: { connection: { saveData: false } },
    });

    prefetcher.schedule();
    prefetcher.schedule();
    expect(prefetch).toHaveBeenCalledTimes(1);

    resolveTask();
    await Promise.resolve();
    await Promise.resolve();

    prefetcher.schedule();
    expect(prefetch).toHaveBeenCalledTimes(2);
  });

  it("navigator.connection.saveData 为 true 时跳过所有预取", () => {
    expect(isSaveDataEnabled({ connection: { saveData: true } })).toBe(true);
    expect(isSaveDataEnabled({ connection: { saveData: false } })).toBe(false);
    expect(isSaveDataEnabled({})).toBe(false);

    const registry = new PrefetchRegistry();
    const prefetch = vi.fn();
    const prefetcher = new IntentPrefetcher({
      key: "host:local",
      prefetch,
      delayMs: 20,
      registry,
      nav: { connection: { saveData: true } },
    });

    prefetcher.schedule();
    vi.advanceTimersByTime(100);
    expect(prefetch).not.toHaveBeenCalled();
  });

  it("deactivate 卸载时取消挂起定时器，避免卸载后幽灵请求", () => {
    const registry = new PrefetchRegistry();
    const prefetch = vi.fn();
    const prefetcher = new IntentPrefetcher({
      key: "host:local",
      prefetch,
      delayMs: 65,
      registry,
      nav: { connection: { saveData: false } },
    });

    prefetcher.schedule();
    vi.advanceTimersByTime(30);
    prefetcher.deactivate();
    vi.advanceTimersByTime(100);
    expect(prefetch).not.toHaveBeenCalled();

    // 真正卸载后：停用期间悬停/聚焦不得再发起预取
    prefetcher.schedule();
    vi.advanceTimersByTime(100);
    expect(prefetch).not.toHaveBeenCalled();
  });

  it("StrictMode 式 deactivate 后再 activate，悬停/聚焦预取仍会执行", () => {
    const registry = new PrefetchRegistry();
    const prefetch = vi.fn();
    const prefetcher = new IntentPrefetcher({
      key: "host:strict",
      prefetch,
      delayMs: 65,
      registry,
      nav: { connection: { saveData: false } },
    });

    // 首次挂载后安排了一次预取，StrictMode 模拟卸载撤销租约并取消它
    prefetcher.activate();
    prefetcher.schedule();
    vi.advanceTimersByTime(30);
    prefetcher.deactivate();

    // 重挂：重新激活后预取恢复
    prefetcher.activate();
    prefetcher.schedule();
    vi.advanceTimersByTime(65);
    expect(prefetch).toHaveBeenCalledTimes(1);
  });
});
