import { describe, expect, it, vi } from "vitest";
import { deriveRenderCapability } from "../render";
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

    // Stage 0：首帧保证静态基底，不阻塞绘制
    expect(scheduler.getSnapshot()).toEqual({
      stage: 0,
      activeTier: 0,
      targetTier: 2,
      reducedMotion: false,
      auroraInteractiveReady: false,
      idleModulesReady: false,
    });

    scheduler.start();
    // 第 1 帧 rAF 后仍停留在 Stage 0，等待双 rAF 确保首帧落地
    expect(sched.flushNextFrame()).toBe(true);
    expect(scheduler.getSnapshot().stage).toBe(0);
    expect(scheduler.getSnapshot().auroraInteractiveReady).toBe(false);

    // 第 2 帧 rAF 后推进到 Stage 1，放行交互极光至目标 Tier 2
    expect(sched.flushNextFrame()).toBe(true);
    expect(scheduler.getSnapshot()).toEqual({
      stage: 1,
      activeTier: 2,
      targetTier: 2,
      reducedMotion: false,
      auroraInteractiveReady: true,
      idleModulesReady: false,
    });

    // Idle 回调触发后推进到 Stage 2，放行重型视觉与图表模块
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

    scheduler.start();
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

  it("低算力能力探测与 PerfGovernor 封顶下严禁越权升档", () => {
    const sched = createFakeSchedulers();
    const tier0Scheduler = new HydrationScheduler({
      capability: LOW_CAP_TIER_0,
      reducedMotion: false,
      scheduleFrame: sched.scheduleFrame,
      cancelFrame: sched.cancelFrame,
      scheduleIdle: sched.scheduleIdle,
      cancelIdle: sched.cancelIdle,
    });

    tier0Scheduler.start();
    sched.flushNextFrame();
    sched.flushNextFrame();
    expect(tier0Scheduler.getSnapshot().stage).toBe(1);
    expect(tier0Scheduler.getSnapshot().targetTier).toBe(0);
    expect(tier0Scheduler.getSnapshot().activeTier).toBe(0);
    expect(tier0Scheduler.getSnapshot().auroraInteractiveReady).toBe(false);

    // 硬件仅允许 Tier 1，且 PerfGovernor 进一步封顶到 0
    const midSched = createFakeSchedulers();
    const tier1Scheduler = new HydrationScheduler({
      capability: MID_CAP_TIER_1,
      reducedMotion: false,
      scheduleFrame: midSched.scheduleFrame,
      cancelFrame: midSched.cancelFrame,
      scheduleIdle: midSched.scheduleIdle,
      cancelIdle: midSched.cancelIdle,
    });
    tier1Scheduler.start();
    midSched.flushNextFrame();
    midSched.flushNextFrame();
    expect(tier1Scheduler.getSnapshot().activeTier).toBe(1);
    expect(tier1Scheduler.getSnapshot().auroraInteractiveReady).toBe(true);

    // PerfGovernor 运行期降档封顶至 0
    tier1Scheduler.updateConstraints({ ceiling: 0 });
    expect(tier1Scheduler.getSnapshot().activeTier).toBe(0);
    expect(tier1Scheduler.getSnapshot().auroraInteractiveReady).toBe(false);
  });

  it("dispose 与 AbortSignal 中止时立即清理未触发的帧与空闲回调", () => {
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

    scheduler.start(controller.signal);
    expect(sched.frames.size).toBe(1);

    // 在首帧 rAF 尚未触发前中止
    controller.abort();
    expect(sched.canceledFrames.length).toBe(1);
    expect(sched.frames.size).toBe(0);
    expect(scheduler.getSnapshot().stage).toBe(0);
    expect(listener).not.toHaveBeenCalled();

    // Stage 1 等待 idle 时 dispose 也必须清理 pending idle
    const sched2 = createFakeSchedulers();
    const scheduler2 = new HydrationScheduler({
      capability: HIGH_CAP,
      reducedMotion: false,
      scheduleFrame: sched2.scheduleFrame,
      cancelFrame: sched2.cancelFrame,
      scheduleIdle: sched2.scheduleIdle,
      cancelIdle: sched2.cancelIdle,
    });
    scheduler2.start();
    sched2.flushNextFrame();
    sched2.flushNextFrame();
    expect(sched2.idles.size).toBe(1);

    scheduler2.dispose();
    expect(sched2.canceledIdles.length).toBe(1);
    expect(sched2.idles.size).toBe(0);
    expect(scheduler2.getSnapshot().stage).toBe(1);
  });
});
