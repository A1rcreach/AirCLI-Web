import type { MaterialTier } from "../../theme/types";
import { isMotionReduced } from "../reduced-motion";
import { getRenderCapability, type RenderCapability } from "../render";

/**
 * 首屏分阶段注水阶段：
 * - 0：Guaranteed First Frame — 轻壳与 CSS/SVG 静态极光基底立即可绘，零首帧阻塞；
 * - 1：Post-First-Paint — 双 rAF 确认首帧落地后，按 Layer 1 静态能力与减弱动效约束平滑升级极光渲染策略；
 * - 2：Idle Defer — requestIdleCallback（及回落定时器）空闲时段释放重型视觉与图表模块（地图、3D 球体、GSAP、ECharts）。
 */
export type HydrationStage = 0 | 1 | 2;

export interface HydrationSnapshot {
  readonly stage: HydrationStage;
  /** 当前允许生效的渲染材质档位（Stage 0 为 0；减弱动效激活时始终停留在 0） */
  readonly activeTier: MaterialTier;
  /** Layer 1 静态能力上限与用户手动封顶共同允许的目标材质档位（不受运行期帧率影响） */
  readonly targetTier: MaterialTier;
  /** 系统 prefers-reduced-motion 或用户减弱动效是否激活 */
  readonly reducedMotion: boolean;
  /**
   * 交互/WebGL 极光舞台是否允许水合挂载（stage >= 1 && activeTier > 0 && !reducedMotion）。
   * 仅由注水阶段、Layer 1 静态能力、用户手动封顶与减弱动效决定；运行期质量治理不会关闭它。
   */
  readonly auroraInteractiveReady: boolean;
  /** 空闲重型模块（地图、3D 地球仪、GSAP 编排、ECharts）是否允许水合挂载（stage >= 2） */
  readonly idleModulesReady: boolean;
}

export interface HydrationConstraints {
  readonly capability?: RenderCapability;
  readonly reducedMotion?: boolean;
  readonly ceiling?: MaterialTier | null;
}

export interface HydrationSchedulerOptions extends HydrationConstraints {
  /** requestIdleCallback 超时上限（毫秒，默认 350ms，避免低负载/高负载下重型模块无限期挂起） */
  readonly idleTimeoutMs?: number;
  /** 可注入帧调度器（单测确定性推进用） */
  readonly scheduleFrame?: (cb: FrameRequestCallback) => number;
  readonly cancelFrame?: (id: number) => void;
  /** 可注入空闲调度器（单测确定性推进用） */
  readonly scheduleIdle?: (cb: () => void, timeoutMs: number) => number;
  readonly cancelIdle?: (id: number) => void;
  readonly onChange?: (snapshot: HydrationSnapshot) => void;
}

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

function defaultScheduleFrame(cb: FrameRequestCallback): number {
  if (typeof requestAnimationFrame === "function") {
    return requestAnimationFrame(cb);
  }
  return setTimeout(() => cb(Date.now()), 16) as unknown as number;
}

function defaultCancelFrame(id: number): void {
  if (typeof cancelAnimationFrame === "function") {
    cancelAnimationFrame(id);
    return;
  }
  clearTimeout(id);
}

function defaultScheduleIdle(cb: () => void, timeoutMs: number): number {
  const win = typeof window !== "undefined" ? (window as IdleWindow) : null;
  if (win && typeof win.requestIdleCallback === "function") {
    return win.requestIdleCallback(cb, { timeout: timeoutMs });
  }
  return setTimeout(cb, Math.min(timeoutMs, 120)) as unknown as number;
}

function defaultCancelIdle(id: number): void {
  const win = typeof window !== "undefined" ? (window as IdleWindow) : null;
  if (win && typeof win.cancelIdleCallback === "function") {
    win.cancelIdleCallback(id);
    return;
  }
  clearTimeout(id);
}

function clampTier(value: number): MaterialTier {
  if (value <= 0) return 0;
  if (value >= 2) return 2;
  return 1;
}

function computeSnapshot(
  stage: HydrationStage,
  capability: RenderCapability,
  reducedMotion: boolean,
  ceiling: MaterialTier | null,
): HydrationSnapshot {
  const capMax = clampTier(capability.maxMaterialTier);
  const targetTier: MaterialTier =
    ceiling === null ? capMax : (Math.min(capMax, clampTier(ceiling)) as MaterialTier);
  const activeTier: MaterialTier =
    stage === 0 || reducedMotion ? 0 : targetTier;
  return {
    stage,
    activeTier,
    targetTier,
    reducedMotion,
    auroraInteractiveReady: stage >= 1 && !reducedMotion && activeTier > 0,
    idleModulesReady: stage >= 2,
  };
}

function snapshotsEqual(a: HydrationSnapshot, b: HydrationSnapshot): boolean {
  return (
    a.stage === b.stage &&
    a.activeTier === b.activeTier &&
    a.targetTier === b.targetTier &&
    a.reducedMotion === b.reducedMotion &&
    a.auroraInteractiveReady === b.auroraInteractiveReady &&
    a.idleModulesReady === b.idleModulesReady
  );
}

/**
 * 首屏分阶段注水调度器（由 Layer 1 RenderCapabilityProbe、用户手动封顶与 prefers-reduced-motion 联合驱动）：
 * - Stage 0 -> Stage 1：双 rAF 确认首帧已绘制后平滑放行交互极光；
 * - Stage 1 -> Stage 2：requestIdleCallback（带 Safari/非浏览器兼容定时器）放行重型视觉与图表；
 * - 支持 AbortSignal 与 dispose()，卸载或中止时零悬挂回调。
 */
export class HydrationScheduler {
  private readonly idleTimeoutMs: number;
  private readonly scheduleFrame: (cb: FrameRequestCallback) => number;
  private readonly cancelFrame: (id: number) => void;
  private readonly scheduleIdle: (cb: () => void, timeoutMs: number) => number;
  private readonly cancelIdle: (id: number) => void;
  private readonly onChange?: (snapshot: HydrationSnapshot) => void;
  private readonly listeners = new Set<() => void>();

  private stage: HydrationStage = 0;
  private capability: RenderCapability;
  private reducedMotion: boolean;
  private ceiling: MaterialTier | null;
  private snapshot: HydrationSnapshot;

  private started = false;
  private disposed = false;
  private pendingRafId: number | null = null;
  private pendingIdleId: number | null = null;
  private abortSignal: AbortSignal | null = null;
  private abortHandler: (() => void) | null = null;

  constructor(options: HydrationSchedulerOptions = {}) {
    this.capability = options.capability ?? getRenderCapability();
    this.reducedMotion = options.reducedMotion ?? isMotionReduced();
    this.ceiling = options.ceiling ?? null;
    this.idleTimeoutMs = options.idleTimeoutMs ?? 350;
    this.scheduleFrame = options.scheduleFrame ?? defaultScheduleFrame;
    this.cancelFrame = options.cancelFrame ?? defaultCancelFrame;
    this.scheduleIdle = options.scheduleIdle ?? defaultScheduleIdle;
    this.cancelIdle = options.cancelIdle ?? defaultCancelIdle;
    this.onChange = options.onChange;
    this.snapshot = computeSnapshot(this.stage, this.capability, this.reducedMotion, this.ceiling);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): HydrationSnapshot => {
    return this.snapshot;
  };

  /** 启动 Stage 0 -> Stage 1 -> Stage 2 推进（幂等；已中止或销毁则忽略）。 */
  start(signal?: AbortSignal): void {
    if (this.disposed || this.started) return;
    if (signal?.aborted) {
      this.dispose();
      return;
    }
    this.started = true;

    if (signal) {
      this.abortSignal = signal;
      this.abortHandler = () => this.dispose();
      signal.addEventListener("abort", this.abortHandler, { once: true });
    }

    // 双 rAF：确保浏览器完成 Stage 0 首帧绘制后再升级至 Stage 1
    this.pendingRafId = this.scheduleFrame(() => {
      if (this.disposed) return;
      this.pendingRafId = this.scheduleFrame(() => {
        this.pendingRafId = null;
        if (this.disposed) return;
        this.advanceTo(1);
        this.pendingIdleId = this.scheduleIdle(() => {
          this.pendingIdleId = null;
          if (this.disposed) return;
          this.advanceTo(2);
        }, this.idleTimeoutMs);
      });
    });
  }

  /** 动态同步硬件能力、减弱动效偏好或用户手动材质封顶。 */
  updateConstraints(next: HydrationConstraints): void {
    if (this.disposed) return;
    if (next.capability !== undefined) this.capability = next.capability;
    if (next.reducedMotion !== undefined) this.reducedMotion = next.reducedMotion;
    if (next.ceiling !== undefined) this.ceiling = next.ceiling;
    this.recompute();
  }

  /** 取消所有未触发的帧/空闲调度并解除订阅。 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.pendingRafId !== null) {
      this.cancelFrame(this.pendingRafId);
      this.pendingRafId = null;
    }
    if (this.pendingIdleId !== null) {
      this.cancelIdle(this.pendingIdleId);
      this.pendingIdleId = null;
    }
    if (this.abortSignal && this.abortHandler) {
      this.abortSignal.removeEventListener("abort", this.abortHandler);
    }
    this.abortSignal = null;
    this.abortHandler = null;
  }

  private advanceTo(nextStage: HydrationStage): void {
    if (nextStage <= this.stage) return;
    this.stage = nextStage;
    this.recompute();
  }

  private recompute(): void {
    const next = computeSnapshot(this.stage, this.capability, this.reducedMotion, this.ceiling);
    if (snapshotsEqual(this.snapshot, next)) return;
    this.snapshot = next;
    this.onChange?.(next);
    for (const listener of this.listeners) {
      listener();
    }
  }
}

/**
 * 脱离 PerfProvider 独立挂载组件（如单测）时的默认就绪快照，
 * 仍严格遵循硬件能力探测与减弱动效约束。
 */
export function createStandaloneHydrationSnapshot(): HydrationSnapshot {
  return computeSnapshot(2, getRenderCapability(), isMotionReduced(), null);
}
