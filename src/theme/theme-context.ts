import { createContext, useContext } from "react";
import type { RenderCapability } from "../primitive/render";
import type { ThemeTransitionOrigin } from "../primitive/theme";
import type {
  MaterialTier,
  StageRenderer,
  ThemeManifest,
  ThemeName,
  ThemeRuntimeBundle,
  ThemeSkinMap,
  ThemeSkinSlot,
} from "./types";

export type ThemeSetting = ThemeName | "system";

export interface ThemeSwitchOptions {
  /** 可选触发点视口坐标（按钮点击/焦点位置），缺省采用对角线极光丝绸揭幕。 */
  readonly origin?: ThemeTransitionOrigin | null;
}

export interface ThemeState {
  theme: ThemeName;
  /** 用户当前选中的原始主题项（包含 "system"） */
  themeSetting: ThemeSetting;
  manifest: ThemeManifest;
  materialTier: MaterialTier;
  /** 启动期探测的不可变渲染能力对象（驱动 Tier 0/1/2 硬件能力上限）。 */
  renderCapability: RenderCapability;
  /** 外部性能守卫设置的材质档位上限（null 表示不施加额外限制）。 */
  materialTierCeiling: MaterialTier | null;
  runtime: ThemeRuntimeBundle | null;
  setTheme: (theme: ThemeName, options?: ThemeSwitchOptions) => void;
  setThemeSetting: (setting: ThemeSetting, options?: ThemeSwitchOptions) => void;
  /** 供性能自适应降级引擎一键平滑收紧或释放材质档位上限。 */
  setMaterialTierCeiling: (tier: MaterialTier | null) => void;
}

export const ThemeContext = createContext<ThemeState | null>(null);

export function useTheme(): ThemeState {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme 必须在 ThemeProvider 内使用");
  return value;
}

/** 可选读取主题上下文：供可在无 Provider 环境下独立单测的壳层与原语使用。 */
export function useOptionalTheme(): ThemeState | null {
  return useContext(ThemeContext);
}

/**
 * 读取当前主题注册的原语视觉皮肤；未注册或位于 ThemeProvider 外时返回 undefined，
 * 原语自动走零额外包装的默认渲染路径。
 */
export function useThemeSkin<K extends ThemeSkinSlot>(slot: K): ThemeSkinMap[K] | undefined {
  const value = useContext(ThemeContext);
  return value?.runtime?.skins?.[slot];
}

/** 读取当前主题注册的独立背景舞台渲染器；未注册或位于 ThemeProvider 外时返回 undefined。 */
export function useThemeStage(): StageRenderer | undefined {
  const value = useContext(ThemeContext);
  return value?.runtime?.Stage;
}
