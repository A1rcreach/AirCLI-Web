/** 主题引擎入口：统一管理 ThemeManifest、html 根属性同步与设置值解析，业务组件不感知具体主题。 */
import {
  getThemeManifest,
  getThemePlugin,
  isDarkTheme,
  listThemeManifests,
  resolveMaterialTier,
  type MaterialTierOptions,
} from "./registry";
import { THEMES, type MaterialTier, type ThemeManifest, type ThemeName } from "./types";
import { includesLiteral } from "../primitive/includes-literal";

export {
  THEMES,
  getThemeManifest,
  getThemePlugin,
  isDarkTheme,
  listThemeManifests,
  resolveMaterialTier,
};
export type {
  ButtonSkinProps,
  ButtonSkinSize,
  ButtonSkinVariant,
  CardSkinProps,
  ColorScheme,
  MaterialTier,
  MotionPreset,
  OverlayPart,
  OverlaySkinProps,
  SidebarChromeSkinProps,
  SoundscapePreset,
  StageAmbient,
  StagePreset,
  StageRenderer,
  StageRendererProps,
  SurfaceMode,
  SurfaceRole,
  ThemeManifest,
  ThemeName,
  ThemePlugin,
  ThemeRuntimeBundle,
  ThemeSkinMap,
  ThemeSkinSlot,
  TopbarChromeSkinProps,
} from "./types";
export type { MaterialTierOptions } from "./registry";

export const DEFAULT_THEME: ThemeName = "dark";
export const REDUCED_TRANSPARENCY_QUERY = "(prefers-reduced-transparency: reduce)";
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function isThemeName(value: unknown): value is ThemeName {
  return includesLiteral(THEMES, value);
}

/** ui.theme 的值 → 实际主题（system 按系统偏好落到 dark 或 light）。 */
export function themeFromSetting(value: string, systemDark = true): ThemeName {
  if (value === "system") return systemDark ? "dark" : "light";
  return isThemeName(value) ? value : DEFAULT_THEME;
}

export function systemPrefersReducedTransparency(): boolean {
  return globalThis.matchMedia?.(REDUCED_TRANSPARENCY_QUERY).matches ?? false;
}

export function systemPrefersReducedMotion(): boolean {
  return globalThis.matchMedia?.(REDUCED_MOTION_QUERY).matches ?? false;
}

export interface AppliedThemeState {
  readonly manifest: ThemeManifest;
  readonly materialTier: MaterialTier;
}

/** 将主题清单与有效材质档位同步写入根元素 dataset，作为全站 CSS 管线与无障碍降级的唯一数据源。 */
export function applyTheme(
  theme: ThemeName,
  root: HTMLElement = document.documentElement,
  options?: MaterialTierOptions,
): AppliedThemeState {
  const manifest = getThemeManifest(theme);
  const reducedTransparency = options?.reducedTransparency ?? systemPrefersReducedTransparency();
  const materialTier = resolveMaterialTier(manifest, {
    reducedTransparency,
    maxTier: options?.maxTier,
  });

  root.dataset.theme = manifest.id;
  root.dataset.colorScheme = manifest.colorScheme;
  root.dataset.surfaceMode = manifest.surfaceMode;
  root.dataset.stage = manifest.stagePreset.ambient;
  root.dataset.motionPreset = manifest.motionPreset;
  root.dataset.soundscapePreset = manifest.soundscapePreset;
  root.dataset.materialTier = String(materialTier);

  return { manifest, materialTier };
}
