import {
  computeTransitionGeometry,
  DEFAULT_THEME_TRANSITION_DURATION_MS,
  resolveThemeTransitionChannel,
} from "./policy";
import {
  InstantTokenSwapStrategy,
  SilkFallbackStrategy,
  ViewTransitionAuroraStrategy,
} from "./strategies";
import type {
  DocumentWithViewTransition,
  ThemeTransitionChannel,
  ThemeTransitionPolicyInput,
  ThemeTransitionRequest,
  ThemeTransitionResult,
  ThemeTransitionStrategy,
} from "./types";

export interface ThemeTransitionOrchestratorOptions {
  readonly document?: DocumentWithViewTransition;
  readonly getViewport?: () => { readonly width: number; readonly height: number };
  readonly strategies?: Partial<Record<ThemeTransitionChannel, ThemeTransitionStrategy>>;
}

function defaultGetViewport(doc?: DocumentWithViewTransition): { width: number; height: number } {
  const win = doc?.defaultView ?? (typeof window !== "undefined" ? window : undefined);
  return {
    width: win?.innerWidth || 1440,
    height: win?.innerHeight || 900,
  };
}

/**
 * 主题切换编排器（ThemeTransitionOrchestrator）：
 * - 策略模式封装 3 条分层通道：instant（减弱动效/降级/Tier 0）、view-transition（原生 VT 方向极光丝绸揭幕）、silk-fallback（兜底极光丝绸层）；
 * - 内置递增序号与 AbortController，快速连续切换主题时立即中断旧过渡并彻底清理 DOM 与状态，杜绝竞态与残影；
 * - 统一在快照前执行 prepare 门控（如 glass 懒加载包就绪），保证零 FOUC 与零布局跳动。
 */
export class ThemeTransitionOrchestrator {
  private readonly doc?: DocumentWithViewTransition;
  private readonly getViewport: () => { readonly width: number; readonly height: number };
  private readonly strategies: Record<ThemeTransitionChannel, ThemeTransitionStrategy>;
  private activeSeq = 0;
  private activeAbort: AbortController | null = null;
  private activeStrategy: ThemeTransitionStrategy | null = null;

  constructor(options: ThemeTransitionOrchestratorOptions = {}) {
    this.doc = options.document;
    this.getViewport = options.getViewport ?? (() => defaultGetViewport(this.doc));
    this.strategies = {
      instant: options.strategies?.instant ?? new InstantTokenSwapStrategy(),
      "view-transition": options.strategies?.["view-transition"] ?? new ViewTransitionAuroraStrategy(),
      "silk-fallback": options.strategies?.["silk-fallback"] ?? new SilkFallbackStrategy(),
    };
  }

  /** 是否存在正在进行中的主题切换。 */
  isTransitioning(): boolean {
    return this.activeAbort !== null;
  }

  /** 主动中断当前在途切换并清理全部过渡层与临时变量。 */
  cancelActive(): void {
    const controller = this.activeAbort;
    const strategy = this.activeStrategy;
    this.activeAbort = null;
    this.activeStrategy = null;
    if (controller && !controller.signal.aborted) {
      controller.abort();
    }
    strategy?.abort?.();
  }

  /** 销毁编排器并释放全部在途过渡。 */
  dispose(): void {
    this.activeSeq += 1;
    this.cancelActive();
  }

  /** 执行一次主题切换编排。 */
  async transition(
    request: ThemeTransitionRequest,
    policyInput: ThemeTransitionPolicyInput = {},
  ): Promise<ThemeTransitionResult> {
    const doc = this.doc ?? (typeof document !== "undefined" ? (document as DocumentWithViewTransition) : undefined);
    const channel = resolveThemeTransitionChannel(policyInput, doc);

    if (!request.force && request.fromTheme === request.toTheme) {
      return {
        status: "noop",
        channel,
        fromTheme: request.fromTheme,
        toTheme: request.toTheme,
        transitionId: this.activeSeq,
      };
    }

    // 快速连续切换：先立即中止上一个在途切换，确保零并发竞态与零 DOM 残留
    this.cancelActive();

    const transitionId = ++this.activeSeq;
    const controller = new AbortController();
    const strategy = this.strategies[channel];

    if (!doc) {
      if (request.prepare) {
        await request.prepare(controller.signal);
      }
      if (controller.signal.aborted || this.activeSeq !== transitionId) {
        return {
          status: "aborted",
          channel,
          fromTheme: request.fromTheme,
          toTheme: request.toTheme,
          transitionId,
        };
      }
      await request.commit();
      return {
        status: "completed",
        channel,
        fromTheme: request.fromTheme,
        toTheme: request.toTheme,
        transitionId,
      };
    }

    this.activeAbort = controller;
    this.activeStrategy = strategy;

    const geometry = computeTransitionGeometry(request.origin, this.getViewport());
    const durationMs = request.durationMs ?? DEFAULT_THEME_TRANSITION_DURATION_MS;

    try {
      const result = await strategy.execute({
        transitionId,
        fromTheme: request.fromTheme,
        toTheme: request.toTheme,
        durationMs,
        geometry,
        signal: controller.signal,
        document: doc,
        prepare: request.prepare,
        commit: request.commit,
      });

      if (this.activeSeq !== transitionId || controller.signal.aborted) {
        return {
          ...result,
          status: "aborted",
        };
      }
      return result;
    } finally {
      if (this.activeAbort === controller) {
        this.activeAbort = null;
        this.activeStrategy = null;
      }
    }
  }
}

export const defaultThemeTransitionOrchestrator = new ThemeTransitionOrchestrator();
