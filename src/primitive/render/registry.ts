import { defaultRenderCapabilityProbe, type RenderCapabilityProbe } from "./probe";
import { CssSilkAuroraStrategy } from "./strategies/cssSilkAurora";
import { MainThreadWebGLStrategy } from "./strategies/mainThreadWebGL";
import { OffscreenCanvasWorkerStrategy } from "./strategies/offscreenWorker";
import type { AuroraRenderStrategy, RenderCapability, RenderStrategyId } from "./types";

/**
 * 轻量渲染策略 DI 注册表：
 * 启动期依据不可变 RenderCapability 绑定唯一选定策略，并维护有序的致命异常回落链
 * （worker-webgl -> main-webgl -> css-silk），杜绝业务组件内散落环境 if 分支。
 */
export class RenderRegistry {
  private readonly strategies: Map<RenderStrategyId, AuroraRenderStrategy>;
  private readonly fallbackStrategy: AuroraRenderStrategy;
  private readonly probe: RenderCapabilityProbe;
  private boundStrategy: AuroraRenderStrategy | null = null;
  private overriddenStrategy: AuroraRenderStrategy | null = null;

  constructor(options?: {
    readonly probe?: RenderCapabilityProbe;
    readonly strategies?: readonly AuroraRenderStrategy[];
  }) {
    this.probe = options?.probe ?? defaultRenderCapabilityProbe;
    const list = options?.strategies ?? [
      new OffscreenCanvasWorkerStrategy(),
      new MainThreadWebGLStrategy(),
      new CssSilkAuroraStrategy(),
    ];
    this.strategies = new Map(list.map((s) => [s.id, s]));
    this.fallbackStrategy = this.strategies.get("css-silk") ?? new CssSilkAuroraStrategy();
  }

  /** 返回当前不可变能力对象。 */
  getCapability(): RenderCapability {
    return this.probe.getCached();
  }

  /** 获取启动期绑定好的唯一策略实例（惰性初始化一次后固定）。 */
  getBoundStrategy(): AuroraRenderStrategy {
    if (this.overriddenStrategy) {
      return this.overriddenStrategy;
    }
    if (!this.boundStrategy) {
      const capability = this.probe.getCached();
      this.boundStrategy =
        this.strategies.get(capability.recommendedStrategy) ??
        this.fallbackStrategy;
    }
    return this.boundStrategy;
  }

  /** 按策略 ID 查询注册策略。 */
  getStrategy(id: RenderStrategyId): AuroraRenderStrategy {
    return this.strategies.get(id) ?? this.fallbackStrategy;
  }

  /** 运行期致命异常（如 Worker 启动超时或上下文丢失）时的下一级回落策略。 */
  getNextFallbackStrategy(failedId: RenderStrategyId): AuroraRenderStrategy | null {
    if (failedId === "worker-webgl") {
      return this.getCapability().mainThreadWebGL
        ? this.getStrategy("main-webgl")
        : this.getStrategy("css-silk");
    }
    if (failedId === "main-webgl") {
      return this.getStrategy("css-silk");
    }
    return null;
  }

  /** 注入自定义策略（单测 DI 替身）。 */
  overrideStrategy(strategy: AuroraRenderStrategy | null): void {
    this.overriddenStrategy = strategy;
  }

  /** 重置绑定缓存（单测或探测缓存重置后使用）。 */
  reset(): void {
    this.boundStrategy = null;
    this.overriddenStrategy = null;
  }
}

export const defaultRenderRegistry = new RenderRegistry();
