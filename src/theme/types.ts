import type { ComponentType } from "react";
import { THEMES, type MaterialTier, type SurfaceMode, type ThemeName } from "../primitive/theme/types";
import type { SurfaceRole } from "../primitive/material/types";
export { THEMES, type MaterialTier, type SurfaceMode, type ThemeName };
export type { SurfaceRole };

/** 主题引擎公开类型契约：集中声明外观、材质管线、舞台光影、动效性格与声景预设。 */

export type ColorScheme = "dark" | "light";

export type StageAmbient = "aurora" | "daylight" | "none";

export interface StagePreset {
  readonly ambient: StageAmbient;
  readonly grain: boolean;
  readonly parallax: boolean;
  readonly lightFollow: boolean;
}

export type MotionPreset = "crisp" | "fluid" | "calm";

export type SoundscapePreset = "studio" | "glass" | "muted";

export interface ThemeManifest {
  readonly id: ThemeName;
  readonly colorScheme: ColorScheme;
  readonly surfaceMode: SurfaceMode;
  readonly materialTierCap: MaterialTier;
  readonly stagePreset: StagePreset;
  readonly motionPreset: MotionPreset;
  readonly soundscapePreset: SoundscapePreset;
}

export interface StageRendererProps {
  readonly manifest: ThemeManifest;
  readonly materialTier: MaterialTier;
}

/** 主题专属独立背景舞台渲染器（挂载于 AppShell 底层，随主题切换动态加载/卸载）。 */
export type StageRenderer = ComponentType<StageRendererProps>;

/** 复杂主题按需懒加载运行时包：可提供独立背景舞台、材质档位探测与挂载清理钩子。 */
export interface ThemeRuntimeBundle {
  readonly Stage?: StageRenderer;
  /** 运行时硬件能力探测：由懒加载主题包计算当前浏览器支持的最高材质档位。 */
  readonly probeMaterialTier?: (env: {
    readonly reducedTransparency: boolean;
    readonly reducedMotion: boolean;
  }) => MaterialTier;
  readonly onMount?: (() => () => void) | (() => void);
}

export interface ThemePlugin {
  readonly manifest: ThemeManifest;
  /** 同步内置运行时包（如 dark 主题的 SDF 透镜舞台），开箱可用、零异步切换空窗。 */
  readonly runtime?: ThemeRuntimeBundle;
  /** 基于动态 import() 的按需运行时加载器；常规纯 Token 主题省略此项，保持 0 KB 额外包体。 */
  readonly loadRuntime?: (signal: AbortSignal) => Promise<ThemeRuntimeBundle>;
}
