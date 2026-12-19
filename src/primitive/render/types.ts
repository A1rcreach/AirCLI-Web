/** 渲染策略唯一标识（零向后兼容，按能力矩阵三选一绑定）。 */
export type RenderStrategyId = "worker-webgl" | "main-webgl" | "css-silk";

/** 渲染会话运行时状态。 */
export type RenderRuntimeState = "running" | "paused" | "static" | "fallback";

/** 设备渲染能力允许的材质档位上限（与主题引擎 MaterialTier 同构）。 */
export type RenderMaterialTier = 0 | 1 | 2;

/**
 * 启动期一次性探测并冻结的不可变渲染能力对象。
 * 同时驱动极光渲染策略绑定与主题引擎 Tier 0/1/2 材质上限。
 */
export interface RenderCapability {
  readonly mainThreadWebGL: boolean;
  readonly offscreenTransfer: boolean;
  readonly cspAllowsWorker: boolean;
  readonly workerWebGL: boolean;
  readonly supportsBackdropBlur: boolean;
  readonly recommendedStrategy: RenderStrategyId;
  readonly maxMaterialTier: RenderMaterialTier;
  readonly reason: string;
  readonly probedAt: number;
}

/** 能力探测矩阵可注入环境（用于单测与非浏览器运行环境确定性验证）。 */
export interface RenderProbeEnv {
  readonly userAgent?: string;
  readonly maxTouchPoints?: number;
  readonly platform?: string;
  readonly mainThreadWebGL?: boolean;
  readonly offscreenTransfer?: boolean;
  readonly cspAllowsWorker?: boolean;
  readonly workerWebGL?: boolean;
  readonly supportsBackdropBlur?: boolean;
  readonly probeWorkerCsp?: () => boolean;
  readonly probeWorkerWebGL?: () => boolean;
  readonly now?: () => number;
}

/**
 * 策略会话质量参数（Layer 2 质量调节器 → 极光渲染会话）：
 * 只缩放视觉复杂度，不改变策略、不卸载会话。
 */
export interface AuroraQualityParams {
  /** 相对基础渲染分辨率倍率（1 = 着色器默认分辨率） */
  readonly renderScale: number;
  /** 片元细节复杂度（0–1） */
  readonly detail: number;
  /** 着色器帧率上限 */
  readonly maxFps: number;
}

/** 极光背景策略挂载上下文。 */
export interface AuroraRenderMountOptions {
  readonly host: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly theme: string;
  readonly reduced: boolean;
  readonly hidden: boolean;
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  readonly quality: AuroraQualityParams;
  readonly onStateChange: (state: RenderRuntimeState) => void;
  readonly onFatalFallback?: () => void;
}

/** 已挂载的极光渲染会话统一控制接口。 */
export interface AuroraRendererSession {
  readonly strategyId: RenderStrategyId;
  resize(width: number, height: number, dpr: number): void;
  setTheme(theme: string): void;
  setVisibility(hidden: boolean): void;
  setReducedMotion(reduced: boolean): void;
  /** 平滑应用质量参数（重设渲染缓冲分辨率、细节与帧率上限），不重建会话。 */
  setQuality(quality: AuroraQualityParams): void;
  dispose(): void;
}

/** 渲染策略接口：Worker WebGL / 主线程 WebGL / CSS+SVG 丝绸极光均实现此契约。 */
export interface AuroraRenderStrategy {
  readonly id: RenderStrategyId;
  readonly label: string;
  mount(options: AuroraRenderMountOptions): AuroraRendererSession;
}
