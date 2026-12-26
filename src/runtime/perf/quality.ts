/**
 * 轨 B：三层解耦的运行期渲染质量治理（独立于轨 A 纯观测者）。
 *
 * - Layer 1 静态能力：由 RenderCapabilityProbe 在入口一次性探测并冻结（maxMaterialTier / 渲染策略），
 *   本模块只读消费，绝不随运行期帧率改写静态能力或材质档位。
 * - Layer 2 滞回质量调节器：冷启动宽限期后，按双阈值 + 连续窗口确认在 full / balanced / low 之间升降档，
 *   只缩放视觉复杂度（着色器渲染分辨率、细节、帧率上限与毛玻璃模糊半径），不卸载任何组件。
 * - Layer 3 硬下限：仅当已处于最低质量档且持续跌破硬下限时，才挂起极光着色器回落 CSS 兜底层；
 *   挂起期间保持轻量恢复监测，连续 5 秒达标后自动恢复并重新挂载。严禁永久停表。
 */

export type RenderQualityLevel = "full" | "balanced" | "low";

export type QualityRegulationMode = "regulating" | "suspended";

/** 质量档位对应的视觉复杂度参数（策略会话接口传给极光着色器）。 */
export interface RenderQualityProfile {
  readonly level: RenderQualityLevel;
  /** 相对基础渲染分辨率倍率（1 = 着色器默认 0.65× 逻辑分辨率） */
  readonly renderScale: number;
  /** 片元细节复杂度：>= 0.85 完整二阶域翘曲；>= 0.6 省略织纹噪声；更低时同时省略二阶翘曲 */
  readonly detail: number;
  /** 着色器帧率上限 */
  readonly maxFps: number;
}

export const RENDER_QUALITY_PROFILES: Readonly<Record<RenderQualityLevel, RenderQualityProfile>> = Object.freeze({
  full: Object.freeze({ level: "full", renderScale: 1, detail: 1, maxFps: 48 }),
  balanced: Object.freeze({ level: "balanced", renderScale: 0.8, detail: 0.7, maxFps: 40 }),
  low: Object.freeze({ level: "low", renderScale: 0.6, detail: 0.45, maxFps: 30 }),
});

export const FULL_RENDER_QUALITY = RENDER_QUALITY_PROFILES.full;

export interface RenderQualitySnapshot {
  readonly level: RenderQualityLevel;
  readonly profile: RenderQualityProfile;
  readonly mode: QualityRegulationMode;
  /** Layer 3 硬下限挂起：极光着色器卸载并回落 CSS 兜底层 */
  readonly shaderSuspended: boolean;
  /** 质量低于 full 或已挂起（供诊断面板只读展示） */
  readonly reduced: boolean;
  readonly reason: string | null;
}

export const INITIAL_RENDER_QUALITY_SNAPSHOT: RenderQualitySnapshot = Object.freeze({
  level: "full",
  profile: FULL_RENDER_QUALITY,
  mode: "regulating",
  shaderSuspended: false,
  reduced: false,
  reason: null,
});

const QUALITY_ORDER: readonly RenderQualityLevel[] = ["full", "balanced", "low"];

export interface QualityRegulatorOptions {
  /** 冷启动宽限期（毫秒，默认 5000）：期间采样窗口不计入任何降档决策 */
  gracePeriodMs?: number;
  /** 低于该 FPS 的窗口视为承压（默认 24，低于省电模式 30fps，避免误降） */
  strainFps?: number;
  /** 不低于该 FPS 且无严重掉帧的窗口视为健康（默认 28，省电 30fps 可正常升档恢复） */
  healthyFps?: number;
  /** 硬下限 FPS（默认 19）：仅在最低质量档持续跌破时才触发 Layer 3 挂起 */
  hardFloorFps?: number;
  /** 连续多少个承压窗口降一档（默认 3） */
  downgradeWindows?: number;
  /** 连续多少个健康窗口升一档（默认 5） */
  upgradeWindows?: number;
  /** 最低质量档下连续多少个硬下限窗口触发挂起（默认 4） */
  suspendWindows?: number;
  /** 挂起后连续多少个健康窗口（每窗口 1 秒）自动恢复（默认 5） */
  recoveryWindows?: number;
}

export interface QualityWindowSample {
  readonly fps: number;
  /** 本窗口内严重掉帧（帧间隔 > 50ms）次数 */
  readonly severeDropsInWindow?: number;
  /** 自治理循环启动以来经过的毫秒数（用于冷启动宽限期判定） */
  readonly elapsedSinceStartMs: number;
}

export interface QualityDecision {
  readonly changed: boolean;
  readonly state: RenderQualitySnapshot;
}

type WindowClass = "hard" | "strained" | "healthy" | "neutral";

export class QualityRegulator {
  private readonly gracePeriodMs: number;
  private readonly strainFps: number;
  private readonly healthyFps: number;
  private readonly hardFloorFps: number;
  private readonly downgradeWindows: number;
  private readonly upgradeWindows: number;
  private readonly suspendWindows: number;
  private readonly recoveryWindows: number;

  private levelIndex = 0;
  private suspended = false;
  private strainStreak = 0;
  private healthyStreak = 0;
  private hardStreak = 0;
  private recoveryStreak = 0;
  private reason: string | null = null;
  private snapshot: RenderQualitySnapshot = INITIAL_RENDER_QUALITY_SNAPSHOT;

  constructor(options: QualityRegulatorOptions = {}) {
    this.gracePeriodMs = options.gracePeriodMs ?? 5000;
    this.strainFps = options.strainFps ?? 24;
    this.healthyFps = options.healthyFps ?? 28;
    this.hardFloorFps = options.hardFloorFps ?? 19;
    this.downgradeWindows = options.downgradeWindows ?? 3;
    this.upgradeWindows = options.upgradeWindows ?? 5;
    this.suspendWindows = options.suspendWindows ?? 4;
    this.recoveryWindows = options.recoveryWindows ?? 5;
  }

  getState(): RenderQualitySnapshot {
    return this.snapshot;
  }

  /** 当前连续承压窗口计数（只读诊断）。 */
  getStrainStreak(): number {
    return this.strainStreak;
  }

  /** 已稳定在 full 且无承压/恢复条纹：允许轨 B 静止休眠。 */
  isSettledAtFull(): boolean {
    return (
      !this.suspended &&
      this.levelIndex === 0 &&
      this.strainStreak === 0 &&
      this.hardStreak === 0 &&
      this.recoveryStreak === 0
    );
  }

  recordWindow(sample: QualityWindowSample): QualityDecision {
    const prev = this.snapshot;
    if (sample.elapsedSinceStartMs < this.gracePeriodMs) {
      return { changed: false, state: prev };
    }

    const cls = this.classify(sample);
    if (this.suspended) {
      this.stepSuspended(cls);
    } else {
      this.stepRegulating(cls, sample);
    }

    this.snapshot = this.buildSnapshot();
    return { changed: !snapshotsEqual(prev, this.snapshot), state: this.snapshot };
  }

  reset(): QualityDecision {
    const prev = this.snapshot;
    this.levelIndex = 0;
    this.suspended = false;
    this.resetStreaks();
    this.reason = null;
    this.snapshot = this.buildSnapshot();
    return { changed: !snapshotsEqual(prev, this.snapshot), state: this.snapshot };
  }

  private classify(sample: QualityWindowSample): WindowClass {
    const severeDrops = sample.severeDropsInWindow ?? 0;
    if (sample.fps < this.hardFloorFps) return "hard";
    if (sample.fps < this.strainFps || severeDrops >= 8) return "strained";
    if (sample.fps >= this.healthyFps && severeDrops < 4) return "healthy";
    return "neutral";
  }

  private stepRegulating(cls: WindowClass, sample: QualityWindowSample): void {
    const atLowest = this.levelIndex === QUALITY_ORDER.length - 1;

    if (cls === "healthy") {
      this.strainStreak = 0;
      this.hardStreak = 0;
      this.healthyStreak += 1;
      if (this.healthyStreak >= this.upgradeWindows && this.levelIndex > 0) {
        this.healthyStreak = 0;
        this.levelIndex -= 1;
        this.reason = this.levelIndex === 0 ? null : this.reason;
      }
      return;
    }

    if (cls === "neutral") {
      this.resetStreaks();
      return;
    }

    // strained 或 hard
    this.healthyStreak = 0;
    this.strainStreak += 1;

    if (!atLowest) {
      this.hardStreak = 0;
      if (this.strainStreak >= this.downgradeWindows) {
        this.strainStreak = 0;
        this.levelIndex += 1;
        this.reason = `quality-down:fps=${sample.fps}`;
      }
      return;
    }

    // Layer 3：仅最低质量档下持续跌破硬下限才挂起
    if (cls === "hard") {
      this.hardStreak += 1;
      if (this.hardStreak >= this.suspendWindows) {
        this.suspended = true;
        this.resetStreaks();
        this.reason = `hard-floor:fps=${sample.fps}`;
      }
    } else {
      this.hardStreak = 0;
    }
  }

  private stepSuspended(cls: WindowClass): void {
    if (cls === "healthy") {
      this.recoveryStreak += 1;
      if (this.recoveryStreak >= this.recoveryWindows) {
        this.suspended = false;
        this.levelIndex = QUALITY_ORDER.length - 1;
        this.resetStreaks();
        this.reason = "recovered:resume-low";
      }
      return;
    }
    this.recoveryStreak = 0;
  }

  private resetStreaks(): void {
    this.strainStreak = 0;
    this.healthyStreak = 0;
    this.hardStreak = 0;
    this.recoveryStreak = 0;
  }

  private buildSnapshot(): RenderQualitySnapshot {
    const level = QUALITY_ORDER[this.levelIndex] ?? "full";
    return {
      level,
      profile: RENDER_QUALITY_PROFILES[level],
      mode: this.suspended ? "suspended" : "regulating",
      shaderSuspended: this.suspended,
      reduced: this.suspended || level !== "full",
      reason: this.reason,
    };
  }
}

function snapshotsEqual(a: RenderQualitySnapshot, b: RenderQualitySnapshot): boolean {
  return (
    a.level === b.level &&
    a.mode === b.mode &&
    a.shaderSuspended === b.shaderSuspended &&
    a.reason === b.reason
  );
}

export interface QualityMonitorRunnerOptions {
  readonly regulator: QualityRegulator;
  readonly onDecision: (decision: QualityDecision) => void;
  readonly now?: () => number;
  /** 无交互且质量为 full 时，停止 rAF 的静止阈值（默认 8000ms） */
  readonly idleSleepMs?: number;
  /** 与 QualityRegulator 冷启动宽限期对齐：宽限期内不休眠（默认 5000ms） */
  readonly gracePeriodMs?: number;
}

const MONITOR_WINDOW_MS = 1000;
/** 帧间隔超过该值计为一次严重掉帧（约 <20fps）。省电 30fps 的 ~33ms 帧间隔不计入。 */
const SEVERE_DROP_INTERVAL_MS = 50;
/** 静止休眠默认阈值：无指针/键盘/滚轮活动且质量 full 时停表 */
const DEFAULT_IDLE_SLEEP_MS = 8000;
const DEFAULT_MONITOR_GRACE_MS = 5000;

const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "wheel", "keydown", "touchstart", "scroll"] as const;

/**
 * 轨 B 采样循环：交互/动画期 60fps 窗口采样；质量已降档或挂起时持续监测以便恢复；
 * 质量 full 且静止超过阈值后休眠 rAF，交互瞬间唤醒——降级判断不因休眠变迟钝。
 */
export class QualityMonitorRunner {
  private readonly regulator: QualityRegulator;
  private readonly onDecision: QualityMonitorRunnerOptions["onDecision"];
  private readonly now: () => number;
  private readonly idleSleepMs: number;
  private readonly gracePeriodMs: number;
  private active = false;
  private rafId: number | null = null;
  private startedAt = 0;
  private frameCount = 0;
  private severeDrops = 0;
  private windowStart = 0;
  private lastFrameTs = 0;
  private lastActivityAt = 0;
  private visibilityListener: (() => void) | null = null;
  private activityListener: (() => void) | null = null;

  constructor(options: QualityMonitorRunnerOptions) {
    this.regulator = options.regulator;
    this.onDecision = options.onDecision;
    this.now = options.now ?? (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
    this.idleSleepMs = options.idleSleepMs ?? DEFAULT_IDLE_SLEEP_MS;
    this.gracePeriodMs = options.gracePeriodMs ?? DEFAULT_MONITOR_GRACE_MS;
  }

  isRunning(): boolean {
    return this.active && this.rafId !== null;
  }

  /** 是否处于启用但已静止休眠（无 rAF） */
  isDormant(): boolean {
    return this.active && this.rafId === null;
  }

  setEnabled(enabled: boolean): void {
    if (enabled === this.active) return;
    this.active = enabled;
    if (!enabled) {
      this.stopLoop();
      this.detachVisibility();
      this.detachActivity();
      return;
    }
    this.startedAt = this.now();
    this.lastActivityAt = this.startedAt;
    this.attachVisibility();
    this.attachActivity();
    if (typeof document === "undefined" || document.visibilityState !== "hidden") {
      this.startLoop();
    }
  }

  /** 外部关键路径（主题切换揭幕等）主动唤醒采样 */
  nudge(): void {
    if (!this.active) return;
    this.lastActivityAt = this.now();
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    this.startLoop();
  }

  private canSleep(now: number): boolean {
    if (now - this.startedAt < this.gracePeriodMs) return false;
    if (!this.regulator.isSettledAtFull()) return false;
    return now - this.lastActivityAt >= this.idleSleepMs;
  }

  private attachActivity(): void {
    if (typeof window === "undefined" || this.activityListener) return;
    this.activityListener = () => {
      this.lastActivityAt = this.now();
      if (this.active && (typeof document === "undefined" || document.visibilityState !== "hidden")) {
        this.startLoop();
      }
    };
    for (const type of ACTIVITY_EVENTS) {
      window.addEventListener(type, this.activityListener, { passive: true, capture: true });
    }
  }

  private detachActivity(): void {
    if (!this.activityListener || typeof window === "undefined") return;
    for (const type of ACTIVITY_EVENTS) {
      window.removeEventListener(type, this.activityListener, { capture: true } as EventListenerOptions);
    }
    this.activityListener = null;
  }

  private attachVisibility(): void {
    if (typeof document === "undefined" || this.visibilityListener) return;
    this.visibilityListener = () => {
      if (document.visibilityState === "hidden") {
        this.stopLoop();
      } else if (this.active) {
        this.lastActivityAt = this.now();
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
    this.resetWindow(this.now());

    const tick = (now: number) => {
      if (!this.active) {
        this.rafId = null;
        return;
      }
      if (this.lastFrameTs > 0 && now - this.lastFrameTs > SEVERE_DROP_INTERVAL_MS) {
        this.severeDrops += 1;
      }
      this.lastFrameTs = now;
      this.frameCount += 1;

      const elapsed = now - this.windowStart;
      if (elapsed >= MONITOR_WINDOW_MS) {
        const fps = Math.max(0, Math.round((this.frameCount * 1000) / elapsed));
        const drops = this.severeDrops;
        this.resetWindow(now);
        const decision = this.regulator.recordWindow({
          fps,
          severeDropsInWindow: drops,
          elapsedSinceStartMs: now - this.startedAt,
        });
        if (decision.changed) this.onDecision(decision);

        // 宽限期后、稳定 full、且静止超过阈值 → 休眠 rAF；承压条纹/降档/挂起时持续监测
        if (this.canSleep(now)) {
          this.rafId = null;
          return;
        }
      }
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private resetWindow(now: number): void {
    this.frameCount = 0;
    this.severeDrops = 0;
    this.windowStart = now;
    this.lastFrameTs = 0;
  }

  private stopLoop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.lastFrameTs = 0;
  }
}

/**
 * 将 Layer 2 质量档位与 Layer 3 挂起状态同步到 <html>：
 * - data-render-quality="full|balanced|low" 驱动 CSS 毛玻璃模糊半径缩放；
 * - data-aurora-suspended="true" 仅在 Layer 3 挂起期间存在，暂停非必要装饰动效。
 */
export function applyRenderQualityAttributes(
  state: RenderQualitySnapshot,
  root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null,
): void {
  if (!root) return;
  root.dataset.renderQuality = state.level;
  if (state.shaderSuspended) {
    root.dataset.auroraSuspended = "true";
  } else {
    delete root.dataset.auroraSuspended;
  }
}

export function clearRenderQualityAttributes(
  root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null,
): void {
  if (!root) return;
  delete root.dataset.renderQuality;
  delete root.dataset.auroraSuspended;
}
