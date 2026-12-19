import type { MaterialTier } from "../../theme/types";

const GOVERNOR_WINDOW_MS = 1000;
const FRAME_DROP_BUDGET_MS = 25;

export interface GovernorOptions {
  /** 低于该 FPS 视为掉帧窗口（默认 42） */
  fpsThreshold?: number;
  /** 单个窗口内掉帧次数达到该阈值即视为持续卡顿（默认 8） */
  frameDropsThreshold?: number;
  /** 单个窗口内 Long Task 达到该次数即视为高阻塞（默认 3） */
  longTasksThreshold?: number;
  /** 连续多少个异常窗口后触发一次材质降级（默认 3） */
  consecutiveWindows?: number;
}

export interface GovernorSample {
  fps: number;
  longTasksInWindow: number;
  frameDropsInWindow?: number;
  currentTier: MaterialTier;
  /** 共享不可变 RenderCapability 推导的硬件材质上限（缺省按 2 计） */
  capabilityMaxTier?: MaterialTier;
}

export interface GovernorState {
  droppedWindows: number;
  autoCeiling: MaterialTier | null;
  degraded: boolean;
  motionPaused: boolean;
  degradeReason: string | null;
}

export interface GovernorDecision {
  changed: boolean;
  state: GovernorState;
}

/**
 * 轨 B：自适应材质降级治理状态机（独立于轨 A 观测者）：
 * 连续 3 个采样窗口 FPS < 42、高频掉帧或高频 Long Task 时，
 * 结合共享不可变能力对象上限平滑逐步降档（Tier 2 -> Tier 1 -> Tier 0），
 * 降档至 Tier 0 时置位 motionPaused 并同步写入 data-perf-degraded="true" 暂停非必要动效。
 */
export class PerfGovernor {
  private readonly fpsThreshold: number;
  private readonly frameDropsThreshold: number;
  private readonly longTasksThreshold: number;
  private readonly consecutiveWindows: number;
  private droppedWindows = 0;
  private autoCeiling: MaterialTier | null = null;
  private degraded = false;
  private motionPaused = false;
  private degradeReason: string | null = null;

  constructor(options: GovernorOptions = {}) {
    this.fpsThreshold = options.fpsThreshold ?? 42;
    this.frameDropsThreshold = options.frameDropsThreshold ?? 8;
    this.longTasksThreshold = options.longTasksThreshold ?? 3;
    this.consecutiveWindows = options.consecutiveWindows ?? 3;
  }

  getState(): GovernorState {
    return {
      droppedWindows: this.droppedWindows,
      autoCeiling: this.autoCeiling,
      degraded: this.degraded,
      motionPaused: this.motionPaused,
      degradeReason: this.degradeReason,
    };
  }

  recordWindow(sample: GovernorSample): GovernorDecision {
    const lowFps = sample.fps < this.fpsThreshold;
    const highFrameDrops = (sample.frameDropsInWindow ?? 0) >= this.frameDropsThreshold;
    const highLongTask = sample.longTasksInWindow >= this.longTasksThreshold;

    if (!lowFps && !highFrameDrops && !highLongTask) {
      if (this.droppedWindows === 0) {
        return { changed: false, state: this.getState() };
      }
      this.droppedWindows = 0;
      return { changed: true, state: this.getState() };
    }

    this.droppedWindows += 1;
    if (this.droppedWindows < this.consecutiveWindows) {
      return { changed: true, state: this.getState() };
    }

    this.droppedWindows = 0;
    const effectiveCurrent = Math.min(
      sample.currentTier,
      sample.capabilityMaxTier ?? 2,
      this.autoCeiling ?? 2,
    ) as MaterialTier;
    const nextCeiling = (effectiveCurrent > 0 ? effectiveCurrent - 1 : 0) as MaterialTier;

    const reason = lowFps
      ? `fps<${this.fpsThreshold} (${sample.fps} fps)`
      : highFrameDrops
        ? `drops>=${this.frameDropsThreshold} (${sample.frameDropsInWindow ?? 0}/s)`
        : `longtask>=${this.longTasksThreshold} (${sample.longTasksInWindow}/s)`;

    const prevCeiling = this.autoCeiling;
    const prevDegraded = this.degraded;
    this.autoCeiling = prevCeiling === null ? nextCeiling : (Math.min(prevCeiling, nextCeiling) as MaterialTier);
    this.degraded = true;
    this.motionPaused = this.autoCeiling === 0;
    this.degradeReason = reason;

    return {
      changed: prevCeiling !== this.autoCeiling || !prevDegraded || true,
      state: this.getState(),
    };
  }

  reset(): GovernorDecision {
    const hadState =
      this.droppedWindows !== 0 ||
      this.autoCeiling !== null ||
      this.degraded ||
      this.motionPaused ||
      this.degradeReason !== null;
    this.droppedWindows = 0;
    this.autoCeiling = null;
    this.degraded = false;
    this.motionPaused = false;
    this.degradeReason = null;
    return { changed: hadState, state: this.getState() };
  }
}

export interface AdaptiveDowngradeRunnerOptions {
  readonly governor: PerfGovernor;
  readonly getContext: () => {
    readonly currentTier: MaterialTier;
    readonly capabilityMaxTier: MaterialTier;
  };
  readonly onDecision: (decision: GovernorDecision) => void;
}

/**
 * 轨 B 独立轻量运行时帧率守护循环：
 * 即使轨 A（HUD / 设置诊断页）完全关闭，也能独立监测持续掉帧并平滑降档；
 * 切后台或已降至 Tier 0 时立即停表释放主线程与电量。
 */
export class AdaptiveDowngradeRunner {
  private readonly governor: PerfGovernor;
  private readonly getContext: AdaptiveDowngradeRunnerOptions["getContext"];
  private readonly onDecision: AdaptiveDowngradeRunnerOptions["onDecision"];
  private active = false;
  private rafId: number | null = null;
  private frameCount = 0;
  private frameDropsInWindow = 0;
  private windowStart = 0;
  private lastFrameTs = 0;
  private visibilityListener: (() => void) | null = null;

  constructor(options: AdaptiveDowngradeRunnerOptions) {
    this.governor = options.governor;
    this.getContext = options.getContext;
    this.onDecision = options.onDecision;
  }

  isRunning(): boolean {
    return this.active && this.rafId !== null;
  }

  setEnabled(enabled: boolean): void {
    if (enabled === this.active) return;
    this.active = enabled;
    if (!enabled) {
      this.stopLoop();
      this.detachVisibility();
      return;
    }
    this.attachVisibility();
    if (typeof document === "undefined" || document.visibilityState !== "hidden") {
      this.startLoop();
    }
  }

  private attachVisibility(): void {
    if (typeof document === "undefined" || this.visibilityListener) return;
    this.visibilityListener = () => {
      if (document.visibilityState === "hidden") {
        this.stopLoop();
      } else if (this.active) {
        this.startLoop();
      }
    };
    document.addEventListener("visibilitychange", this.visibilityListener);
  }

  private detachVisibility(): void {
    if (this.visibilityListener && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", this.visibilityListener);
      this.visibilityListener = null;
    }
  }

  private startLoop(): void {
    if (this.rafId !== null || typeof requestAnimationFrame !== "function") return;
    const ctx = this.getContext();
    if (Math.min(ctx.currentTier, ctx.capabilityMaxTier) <= 0) return;

    this.frameCount = 0;
    this.frameDropsInWindow = 0;
    this.windowStart = typeof performance !== "undefined" ? performance.now() : Date.now();
    this.lastFrameTs = this.windowStart;

    const tick = (now: number) => {
      if (!this.active) {
        this.rafId = null;
        return;
      }
      if (this.lastFrameTs > 0 && now - this.lastFrameTs > FRAME_DROP_BUDGET_MS) {
        this.frameDropsInWindow += 1;
      }
      this.lastFrameTs = now;
      this.frameCount += 1;

      const elapsed = now - this.windowStart;
      if (elapsed >= GOVERNOR_WINDOW_MS) {
        const fps = Math.max(0, Math.round((this.frameCount * 1000) / elapsed));
        const drops = this.frameDropsInWindow;
        this.frameCount = 0;
        this.frameDropsInWindow = 0;
        this.windowStart = now;

        const currentCtx = this.getContext();
        const decision = this.governor.recordWindow({
          fps,
          frameDropsInWindow: drops,
          longTasksInWindow: 0,
          currentTier: currentCtx.currentTier,
          capabilityMaxTier: currentCtx.capabilityMaxTier,
        });
        if (decision.changed) {
          this.onDecision(decision);
        }
        if (decision.state.autoCeiling === 0) {
          this.stopLoop();
          return;
        }
      }
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.lastFrameTs = 0;
  }

  dispose(): void {
    this.active = false;
    this.stopLoop();
    this.detachVisibility();
  }
}

/** 同步 <html> 上的 data-perf-degraded 属性，供 CSS 样式层暂停非必要呼吸/视差动画。 */
export function applyPerfDegradedAttribute(
  degraded: boolean,
  root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null,
): void {
  if (!root) return;
  if (degraded) {
    root.dataset.perfDegraded = "true";
  } else {
    delete root.dataset.perfDegraded;
  }
}
