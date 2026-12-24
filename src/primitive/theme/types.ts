export const THEMES = ["light", "dark", "glass", "violet", "slate", "lumen"] as const;
export type ThemeName = (typeof THEMES)[number];

/** 表面材质模式：solid 为实色基底，frosted 为多层模糊玻璃，refractive 为阶段 3 预留的光学折射管线。 */
export type SurfaceMode = "solid" | "frosted" | "refractive";

/** 材质渲染降级档位：0 = 实色/减弱透明降级，1 = 标准光学模糊玻璃，2 = 运行时能力探测折射玻璃。 */
export type MaterialTier = 0 | 1 | 2;

import type { RenderCapability, RenderMaterialTier } from "../render";

/** 主题切换分层通道：由能力探测、性能降级守卫与减弱动效联合决策。 */
export type ThemeTransitionChannel = "instant" | "view-transition" | "silk-fallback";

/** 触发点视口坐标（单位 px，通常来自主题切换按钮点击位置或按钮中心）。 */
export interface ThemeTransitionOrigin {
  readonly x: number;
  readonly y: number;
}

/** 离屏预计算的极光丝绸揭幕几何参数（零运行时布局查询）。 */
export interface ThemeTransitionGeometry {
  readonly originX: number;
  readonly originY: number;
  readonly originXPercent: number;
  readonly originYPercent: number;
  readonly maxRadiusPx: number;
  readonly angleDeg: number;
  readonly fromDiagonal: boolean;
}

/** 策略决策输入：聚合渲染能力上限、性能降级态、减弱动效与 View Transitions 支持度。 */
export interface ThemeTransitionPolicyInput {
  readonly reducedMotion?: boolean;
  readonly auroraSuspended?: boolean;
  readonly capability?: Pick<RenderCapability, "maxMaterialTier">;
  readonly materialTierCeiling?: RenderMaterialTier | null;
  readonly supportsViewTransition?: boolean;
}

/** 发起一次主题切换编排的完整请求契约。 */
export interface ThemeTransitionRequest {
  readonly fromTheme: string;
  readonly toTheme: string;
  /** 可选触发坐标（缺省按对角线方向展开极光丝绸揭幕）。 */
  readonly origin?: ThemeTransitionOrigin | null;
  /** 目标主题就绪门控（例如 glass 懒加载运行时包与样式就绪），在快照与切换前完成，杜绝 FOUC。 */
  readonly prepare?: (signal: AbortSignal) => Promise<void> | void;
  /** 单一原子提交回调：在过渡快照后同步更新 data-theme 与状态树。 */
  readonly commit: () => void;
  /** 过渡时长（ms，默认 520ms）。 */
  readonly durationMs?: number;
  /** 即使 fromTheme === toTheme 也强制执行提交（用于特殊强制同步场景）。 */
  readonly force?: boolean;
}

/** View Transitions API 最小类型契约（避免不同 DOM lib 版本差异，便于单测注入）。 */
export interface ViewTransitionLike {
  readonly ready: Promise<void>;
  readonly finished: Promise<void>;
  readonly updateCallbackDone: Promise<void>;
  skipTransition(): void;
}

export type DocumentWithViewTransition = Omit<Document, "startViewTransition"> & {
  startViewTransition?: (updateCallback: () => void | Promise<void>) => ViewTransitionLike;
};

/** 传给具体切换策略的执行上下文。 */
export interface ThemeTransitionExecutionContext {
  readonly transitionId: number;
  readonly fromTheme: string;
  readonly toTheme: string;
  readonly durationMs: number;
  readonly geometry: ThemeTransitionGeometry;
  readonly signal: AbortSignal;
  readonly document: DocumentWithViewTransition;
  readonly prepare?: (signal: AbortSignal) => Promise<void> | void;
  readonly commit: () => void;
}

/** 主题切换执行结果。 */
export interface ThemeTransitionResult {
  readonly status: "completed" | "aborted" | "noop";
  readonly channel: ThemeTransitionChannel;
  readonly fromTheme: string;
  readonly toTheme: string;
  readonly transitionId: number;
}

/** 主题切换通道策略接口（Strategy Pattern）。 */
export interface ThemeTransitionStrategy {
  readonly channel: ThemeTransitionChannel;
  execute(context: ThemeTransitionExecutionContext): Promise<ThemeTransitionResult>;
  abort?(): void;
}
