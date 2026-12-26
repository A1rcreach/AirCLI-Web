import {
  THEMES,
  type MaterialTier,
  type ThemeManifest,
  type ThemeName,
  type ThemePlugin,
} from "./types";
import { DarkStage } from "./DarkStage";

const THEME_PLUGINS: Readonly<Record<ThemeName, ThemePlugin>> = {
  light: {
    manifest: {
      id: "light",
      colorScheme: "light",
      surfaceMode: "solid",
      materialTierCap: 1,
      stagePreset: {
        ambient: "aurora",
        grain: false,
        parallax: true,
        lightFollow: true,
      },
      motionPreset: "crisp",
      soundscapePreset: "studio",
    },
  },
  dark: {
    manifest: {
      id: "dark",
      colorScheme: "dark",
      surfaceMode: "solid",
      materialTierCap: 2,
      stagePreset: {
        ambient: "aurora",
        grain: true,
        parallax: true,
        lightFollow: true,
      },
      motionPreset: "crisp",
      soundscapePreset: "studio",
    },
    runtime: {
      Stage: DarkStage,
    },
  },
  glass: {
    manifest: {
      id: "glass",
      colorScheme: "light",
      surfaceMode: "refractive",
      materialTierCap: 2,
      stagePreset: {
        ambient: "daylight",
        grain: true,
        parallax: true,
        lightFollow: true,
      },
      motionPreset: "fluid",
      soundscapePreset: "glass",
    },
    loadRuntime: async (signal) => {
      if (signal.aborted) throw new DOMException("Theme runtime load aborted", "AbortError");
      const bundle = await import("./packs/glass");
      if (signal.aborted) throw new DOMException("Theme runtime load aborted", "AbortError");
      return bundle;
    },
  },
};

export function getThemePlugin(id: ThemeName): ThemePlugin {
  return THEME_PLUGINS[id];
}

export function getThemeManifest(id: ThemeName): ThemeManifest {
  return THEME_PLUGINS[id].manifest;
}

export function listThemeManifests(): readonly ThemeManifest[] {
  return THEMES.map((id) => THEME_PLUGINS[id].manifest);
}

/** 是否为深色主题（统一由 ThemeManifest.colorScheme 推导）。 */
export function isDarkTheme(id: ThemeName): boolean {
  return THEME_PLUGINS[id].manifest.colorScheme === "dark";
}

export interface MaterialTierOptions {
  readonly reducedTransparency?: boolean;
  /** 可选外部档位上限（例如运行时硬件能力或降级守卫）。 */
  readonly maxTier?: MaterialTier;
}

/**
 * 唯一材质降级档位解析函数：
 * - reduced-transparency 强制退化到 Tier 0（实色高不透明度、零模糊）；
 * - 否则取主题上限与外部上限的较小值。
 */
export function resolveMaterialTier(
  manifest: ThemeManifest,
  options: MaterialTierOptions = {},
): MaterialTier {
  if (options.reducedTransparency) return 0;
  const ceiling = options.maxTier ?? 2;
  return Math.min(manifest.materialTierCap, ceiling) as MaterialTier;
}
