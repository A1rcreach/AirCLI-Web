import { describe, expect, it, vi } from "vitest";
import { deriveRenderCapability } from "../../primitive/render";
import { HydrationScheduler } from "./hydration";

function createFakeSchedulers() {
  let nextId = 1;
  const frames = new Map<number, FrameRequestCallback>();
  const idles = new Map<number, () => void>();
  const canceledFrames: number[] = [];
  const canceledIdles: number[] = [];

  return {
    frames,
    idles,
    canceledFrames,
    canceledIdles,
    scheduleFrame: (cb: FrameRequestCallback) => {
      const id = nextId++;
      frames.set(id, cb);
      return id;
    },
    cancelFrame: (id: number) => {
      canceledFrames.push(id);
      frames.delete(id);
    },
    scheduleIdle: (cb: () => void) => {
      const id = nextId++;
      idles.set(id, cb);
      return id;
    },
    cancelIdle: (id: number) => {
      canceledIdles.push(id);
      idles.delete(id);
    },
    flushNextFrame: () => {
      const first = frames.entries().next().value as [number, FrameRequestCallback] | undefined;
      if (!first) return false;
      frames.delete(first[0]);
      first[1](performance.now());
      return true;
    },
    flushNextIdle: () => {
      const first = idles.entries().next().value as [number, () => void] | undefined;
      if (!first) return false;
      idles.delete(first[0]);
      first[1]();
      return true;
    },
  };
}

const HIGH_CAP = deriveRenderCapability({
  mainThreadWebGL: true,
  offscreenTransfer: true,
  cspAllowsWorker: true,
  workerWebGL: true,
  supportsBackdropBlur: true,
});

const LOW_CAP_TIER_0 = deriveRenderCapability({
  mainThreadWebGL: false,
  offscreenTransfer: false,
  cspAllowsWorker: false,
  workerWebGL: false,
  supportsBackdropBlur: false,
});

const MID_CAP_TIER_1 = deriveRenderCapability({
  mainThreadWebGL: false,
  offscreenTransfer: false,
  cspAllowsWorker: false,
  workerWebGL: false,
  supportsBackdropBlur: true,
});

describe("HydrationScheduler 首屏分阶段注水调度", () => {
  it("按 Stage 0 -> 双 rAF Stage 1 -> Idle Stage 2 顺序推进并通知订阅者", () => {
    const sched = createFakeSchedulers();
    const seenStages: number[] = [];
    const scheduler = new HydrationScheduler({
      capability: HIGH_CAP,
      reducedMotion: false,
      scheduleFrame: sched.scheduleFrame,
      cancelFrame: sched.cancelFrame,
      scheduleIdle: sched.scheduleIdle,
      cancelIdle: sched.cancelIdle,
      onChange: (snap) => seenStages.push(snap.stage),
    });

    expect(scheduler.getSnapshot()).toEqual({
      stage: 0,
      activeTier: 0,
      targetTier: 2,
      reducedMotion: false,
      auroraInteractiveReady: false,
      idleModulesReady: false,
    });

    scheduler.activate();
    expect(sched.flushNextFrame()).toBe(true);
    expect(scheduler.getSnapshot().stage).toBe(0);
    expect(scheduler.getSnapshot().auroraInteractiveReady).toBe(false);

    expect(sched.flushNextFrame()).toBe(true);
    expect(scheduler.getSnapshot()).toEqual({
      stage: 1,
      activeTier: 2,
      targetTier: 2,
      reducedMotion: false,
      auroraInteractiveReady: true,
      idleModulesReady: false,
    });

    expect(sched.flushNextIdle()).toBe(true);
    expect(scheduler.getSnapshot()).toEqual({
      stage: 2,
      activeTier: 2,
      targetTier: 2,
      reducedMotion: false,
      auroraInteractiveReady: true,
      idleModulesReady: true,
    });
    expect(seenStages).toEqual([1, 2]);
  });

  it("prefers-reduced-motion 激活时始终停留在静态 Tier 0，不强制升档极光动效", () => {
    const sched = createFakeSchedulers();
    const scheduler = new HydrationScheduler({
      capability: HIGH_CAP,
      reducedMotion: true,
      scheduleFrame: sched.scheduleFrame,
      cancelFrame: sched.cancelFrame,
      scheduleIdle: sched.scheduleIdle,
      cancelIdle: sched.cancelIdle,
    });

    scheduler.activate();
    sched.flushNextFrame();
    sched.flushNextFrame();
    expect(scheduler.getSnapshot().stage).toBe(1);
    expect(scheduler.getSnapshot().activeTier).toBe(0);
    expect(scheduler.getSnapshot().auroraInteractiveReady).toBe(false);

    sched.flushNextIdle();
    expect(scheduler.getSnapshot().stage).toBe(2);
    expect(scheduler.getSnapshot().activeTier).toBe(0);
    expect(scheduler.getSnapshot().auroraInteractiveReady).toBe(false);
    expect(scheduler.getSnapshot().idleModulesReady).toBe(true);
  });

  it("低算力能力探测与用户手动封顶下严禁越权升档", () => {
    const sched = createFakeSchedulers();
    const tier0Scheduler = new HydrationScheduler({
      capability: LOW_CAP_TIER_0,
      reducedMotion: false,
      scheduleFrame: sched.scheduleFrame,
      cancelFrame: sched.cancelFrame,
      scheduleIdle: sched.scheduleIdle,
      cancelIdle: sched.cancelIdle,
    });

    tier0Scheduler.activate();
    sched.flushNextFrame();
    sched.flushNextFrame();
    expect(tier0Scheduler.getSnapshot().stage).toBe(1);
    expect(tier0Scheduler.getSnapshot().targetTier).toBe(0);
    expect(tier0Scheduler.getSnapshot().activeTier).toBe(0);
    expect(tier0Scheduler.getSnapshot().auroraInteractiveReady).toBe(false);

    const midSched = createFakeSchedulers();
    const tier1Scheduler = new HydrationScheduler({
      capability: MID_CAP_TIER_1,
      reducedMotion: false,
      scheduleFrame: midSched.scheduleFrame,
      cancelFrame: midSched.cancelFrame,
      scheduleIdle: midSched.scheduleIdle,
      cancelIdle: midSched.cancelIdle,
    });
    tier1Scheduler.activate();
    midSched.flushNextFrame();
    midSched.flushNextFrame();
    expect(tier1Scheduler.getSnapshot().activeTier).toBe(1);
    expect(tier1Scheduler.getSnapshot().auroraInteractiveReady).toBe(true);

    tier1Scheduler.updateConstraints({ ceiling: 0 });
    expect(tier1Scheduler.getSnapshot().activeTier).toBe(0);
    expect(tier1Scheduler.getSnapshot().auroraInteractiveReady).toBe(false);
  });

  it("deactivate 与 AbortSignal 中止时立即清理未触发的帧与空闲回调，并可再次 activate", () => {
    const sched = createFakeSchedulers();
    const listener = vi.fn();
    const controller = new AbortController();
    const scheduler = new HydrationScheduler({
      capability: HIGH_CAP,
      reducedMotion: false,
      scheduleFrame: sched.scheduleFrame,
      cancelFrame: sched.cancelFrame,
      scheduleIdle: sched.scheduleIdle,
      cancelIdle: sched.cancelIdle,
    });
    scheduler.subscribe(listener);

    scheduler.activate(controller.signal);
    expect(sched.frames.size).toBe(1);
    expect(scheduler.isActive()).toBe(true);

    controller.abort();
    expect(sched.canceledFrames.length).toBe(1);
    expect(sched.frames.size).toBe(0);
    expect(scheduler.getSnapshot().stage).toBe(0);
    expect(scheduler.isActive()).toBe(false);
    expect(listener).not.toHaveBeenCalled();

    const sched2 = createFakeSchedulers();
    const scheduler2 = new HydrationScheduler({
      capability: HIGH_CAP,
      reducedMotion: false,
      scheduleFrame: sched2.scheduleFrame,
      cancelFrame: sched2.cancelFrame,
      scheduleIdle: sched2.scheduleIdle,
      cancelIdle: sched2.cancelIdle,
    });
    scheduler2.activate();
    sched2.flushNextFrame();
    sched2.flushNextFrame();
    expect(sched2.idles.size).toBe(1);

    scheduler2.deactivate();
    expect(sched2.canceledIdles.length).toBe(1);
    expect(sched2.idles.size).toBe(0);
    expect(scheduler2.getSnapshot().stage).toBe(1);
    expect(scheduler2.isActive()).toBe(false);

    // 重挂：从 Stage 1 续跑到 Stage 2
    scheduler2.activate();
    expect(sched2.idles.size).toBe(1);
    sched2.flushNextIdle();
    expect(scheduler2.getSnapshot().stage).toBe(2);
    expect(scheduler2.getSnapshot().idleModulesReady).toBe(true);
  });

  it("StrictMode 式 activate → deactivate → activate 后可推进到 Stage 2", () => {
    const sched = createFakeSchedulers();
    const scheduler = new HydrationScheduler({
      capability: HIGH_CAP,
      reducedMotion: false,
      scheduleFrame: sched.scheduleFrame,
      cancelFrame: sched.cancelFrame,
      scheduleIdle: sched.scheduleIdle,
      cancelIdle: sched.cancelIdle,
    });

    scheduler.activate();
    expect(sched.frames.size).toBe(1);
    scheduler.deactivate();
    expect(sched.frames.size).toBe(0);
    expect(scheduler.getSnapshot().stage).toBe(0);

    scheduler.activate();
    sched.flushNextFrame();
    sched.flushNextFrame();
    sched.flushNextIdle();
    expect(scheduler.getSnapshot()).toMatchObject({
      stage: 2,
      auroraInteractiveReady: true,
      idleModulesReady: true,
    });
  });

  it("旧世代迟到的 rAF/idle 回调不会推进新世代", () => {
    const sched = createFakeSchedulers();
    const scheduler = new HydrationScheduler({
      capability: HIGH_CAP,
      reducedMotion: false,
      scheduleFrame: sched.scheduleFrame,
      cancelFrame: sched.cancelFrame,
      scheduleIdle: sched.scheduleIdle,
      cancelIdle: sched.cancelIdle,
    });

    scheduler.activate();
    // 取出第一世代的帧回调，但不通过 cancel 路径——模拟迟到回调
    const staleEntries = [...sched.frames.entries()];
    expect(staleEntries.length).toBe(1);
    const staleFirst = staleEntries[0];
    if (!staleFirst) throw new Error("expected stale frame");
    const staleCb = staleFirst[1];

    scheduler.deactivate();
    // 手动复活迟到回调（不经 cancel 清理的极端路径）
    staleCb(performance.now());
    expect(scheduler.getSnapshot().stage).toBe(0);

    scheduler.activate();
    // 新世代双 rAF + idle
    sched.flushNextFrame();
    sched.flushNextFrame();
    // 若旧世代第二帧也迟到触发，不得干扰
    for (const [, cb] of staleEntries) cb(performance.now());
    expect(scheduler.getSnapshot().stage).toBe(1);

    sched.flushNextIdle();
    expect(scheduler.getSnapshot().stage).toBe(2);
    expect(scheduler.getSnapshot().auroraInteractiveReady).toBe(true);
    expect(scheduler.getSnapshot().idleModulesReady).toBe(true);
  });

  it("停用态仍可 updateConstraints，重挂后立即按新约束生效", () => {
    const sched = createFakeSchedulers();
    const scheduler = new HydrationScheduler({
      capability: HIGH_CAP,
      reducedMotion: false,
      scheduleFrame: sched.scheduleFrame,
      cancelFrame: sched.cancelFrame,
      scheduleIdle: sched.scheduleIdle,
      cancelIdle: sched.cancelIdle,
    });
    scheduler.activate();
    scheduler.deactivate();
    scheduler.updateConstraints({ ceiling: 0 });
    expect(scheduler.getSnapshot().targetTier).toBe(0);

    scheduler.activate();
    sched.flushNextFrame();
    sched.flushNextFrame();
    expect(scheduler.getSnapshot().activeTier).toBe(0);
    expect(scheduler.getSnapshot().auroraInteractiveReady).toBe(false);
  });
});
