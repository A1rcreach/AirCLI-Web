import type { MaterialTier } from "../../theme/types";

export interface GovernorOptions {
  /** 低于该 FPS 视为掉帧窗口（默认 42） */
  fpsThreshold?: number;
  /** 单个窗口内 Long Task 达到该次数即视为高阻塞（默认 3） */
  longTasksThreshold?: number;
  /** 连续多少个异常窗口后触发一次材质降级（默认 3） */
  consecutiveWindows?: number;
}

export interface GovernorSample {
  fps: number;
  longTasksInWindow: number;
  currentTier: MaterialTier;
}

export interface GovernorState {
  droppedWindows: number;
  autoCeiling: MaterialTier | null;
  degraded: boolean;
  degradeReason: string | null;
}

export interface GovernorDecision {
  changed: boolean;
  state: GovernorState;
}

/**
 * 自适应性能降级状态机：
 * 连续 3 个采样窗口 FPS < 42 或高频 Long Task 时，平滑下调材质档位上限（Tier 2 -> Tier 1 -> Tier 0）；
 * 当降级到 Tier 0 时由上层同步在 <html> 写入 data-perf-degraded="true" 暂停非必要背景动画。
 */
export class PerfGovernor {
  private readonly fpsThreshold: number;
  private readonly longTasksThreshold: number;
  private readonly consecutiveWindows: number;
  private droppedWindows = 0;
  private autoCeiling: MaterialTier | null = null;
  private degraded = false;
  private degradeReason: string | null = null;

  constructor(options: GovernorOptions = {}) {
    this.fpsThreshold = options.fpsThreshold ?? 42;
    this.longTasksThreshold = options.longTasksThreshold ?? 3;
    this.consecutiveWindows = options.consecutiveWindows ?? 3;
  }

  getState(): GovernorState {
    return {
      droppedWindows: this.droppedWindows,
      autoCeiling: this.autoCeiling,
      degraded: this.degraded,
      degradeReason: this.degradeReason,
    };
  }

  recordWindow(sample: GovernorSample): GovernorDecision {
    const lowFps = sample.fps < this.fpsThreshold;
    const highLongTask = sample.longTasksInWindow >= this.longTasksThreshold;

    if (!lowFps && !highLongTask) {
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
    const nextCeiling = (sample.currentTier > 0 ? sample.currentTier - 1 : 0) as MaterialTier;
    const reason = lowFps
      ? `fps<${this.fpsThreshold} (${sample.fps} fps)`
      : `longtask>=${this.longTasksThreshold} (${sample.longTasksInWindow}/s)`;

    const prevCeiling = this.autoCeiling;
    const prevDegraded = this.degraded;
    this.autoCeiling = prevCeiling === null ? nextCeiling : (Math.min(prevCeiling, nextCeiling) as MaterialTier);
    this.degraded = true;
    this.degradeReason = reason;

    return {
      changed: prevCeiling !== this.autoCeiling || !prevDegraded || true,
      state: this.getState(),
    };
  }

  reset(): GovernorDecision {
    const hadState =
      this.droppedWindows !== 0 || this.autoCeiling !== null || this.degraded || this.degradeReason !== null;
    this.droppedWindows = 0;
    this.autoCeiling = null;
    this.degraded = false;
    this.degradeReason = null;
    return { changed: hadState, state: this.getState() };
  }
}

/** 同步 <html> 上的 data-perf-degraded 属性，供 CSS 样式层暂停非必要呼吸/视差动画。 */
export function applyPerfDegradedAttribute(degraded: boolean, root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null): void {
  if (!root) return;
  if (degraded) {
    root.dataset.perfDegraded = "true";
  } else {
    delete root.dataset.perfDegraded;
  }
}
