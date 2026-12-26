import type { MaterialTier } from "../../primitive/theme/types";
import { isMotionReduced } from "../../primitive/reduced-motion";
import { getRenderCapability, type RenderCapability } from "../../primitive/render";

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
  return typeof window !== "undefined"
    ? window.setTimeout(() => cb(Date.now()), 16)
    : Number(setTimeout(() => cb(Date.now()), 16));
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
  return typeof window !== "undefined"
    ? window.setTimeout(cb, Math.min(timeoutMs, 120))
    : Number(setTimeout(cb, Math.min(timeoutMs, 120)));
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
 * 首屏分阶段注水调度器（宿主实例）。
 * 生命周期模型：Host + Activation Lease——activate() 签发带世代号的租约，
 * deactivate() 只撤销当次租约并清理定时器；实例可被 StrictMode 重挂反复激活，
 * 旧世代迟到回调因 epoch 不匹配自动失效。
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

  /**
   * 激活租约世代：每次 activate() 递增；deactivate() 将 activeEpoch 置 0。
   * 迟到的旧世代 rAF / idle 回调因 epoch 不匹配被丢弃，宿主实例永不打永久墓碑。
   */
  private epoch = 0;
  private activeEpoch = 0;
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

  /** 当前是否持有有效激活租约（StrictMode 重挂前 cleanup 后为 false）。 */
  isActive(): boolean {
    return this.activeEpoch !== 0;
  }

  /**
   * 激活一份带世代号的注水租约：从当前 stage 幂等续跑至 Stage 2。
   * 若已有租约，先撤销旧租约再签发新世代（旧 rAF/idle 自动失效）。
   */
  activate(signal?: AbortSignal): void {
    this.deactivate();
    if (signal?.aborted) return;

    const epoch = ++this.epoch;
    this.activeEpoch = epoch;

    if (signal) {
      this.abortSignal = signal;
      this.abortHandler = () => {
        if (this.activeEpoch === epoch) this.deactivate();
      };
      signal.addEventListener("abort", this.abortHandler, { once: true });
    }

    this.scheduleProgression(epoch);
  }

  /**
   * 撤销当前激活租约：取消未触发的帧/空闲回调并卸掉 AbortSignal，
   * 不重置 stage、不打永久墓碑——宿主实例可再次 activate()。
   */
  deactivate(): void {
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
    this.activeEpoch = 0;
  }

  /** 动态同步硬件能力、减弱动效偏好或用户手动材质封顶（停用态亦可更新，重挂后立即生效）。 */
  updateConstraints(next: HydrationConstraints): void {
    if (next.capability !== undefined) this.capability = next.capability;
    if (next.reducedMotion !== undefined) this.reducedMotion = next.reducedMotion;
    if (next.ceiling !== undefined) this.ceiling = next.ceiling;
    this.recompute();
  }

  private scheduleProgression(epoch: number): void {
    if (this.activeEpoch !== epoch) return;
    if (this.stage >= 2) return;

    if (this.stage === 0) {
      this.pendingRafId = this.scheduleFrame(() => {
        if (this.activeEpoch !== epoch) return;
        this.pendingRafId = this.scheduleFrame(() => {
          this.pendingRafId = null;
          if (this.activeEpoch !== epoch) return;
          this.advanceTo(1);
          this.armIdle(epoch);
        });
      });
      return;
    }

    if (this.stage === 1) {
      this.armIdle(epoch);
    }
  }

  private armIdle(epoch: number): void {
    if (this.activeEpoch !== epoch || this.stage >= 2) return;
    this.pendingIdleId = this.scheduleIdle(() => {
      this.pendingIdleId = null;
      if (this.activeEpoch !== epoch) return;
      this.advanceTo(2);
    }, this.idleTimeoutMs);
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
