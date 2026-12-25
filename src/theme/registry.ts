import {
  THEMES,
  type MaterialTier,
  type ThemeManifest,
  type ThemeName,
  type ThemePlugin,
} from "./types";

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
      materialTierCap: 1,
      stagePreset: {
        ambient: "aurora",
        grain: true,
        parallax: true,
        lightFollow: true,
      },
      motionPreset: "crisp",
      soundscapePreset: "studio",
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
  violet: {
    manifest: {
      id: "violet",
      colorScheme: "dark",
      surfaceMode: "solid",
      materialTierCap: 1,
      stagePreset: {
        ambient: "aurora",
        grain: true,
        parallax: true,
        lightFollow: true,
      },
      motionPreset: "crisp",
      soundscapePreset: "studio",
    },
  },
  lumen: {
    manifest: {
      id: "lumen",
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
    loadRuntime: async (signal) => {
      if (signal.aborted) throw new DOMException("Theme runtime load aborted", "AbortError");
      const bundle = await import("./packs/lumen");
      if (signal.aborted) throw new DOMException("Theme runtime load aborted", "AbortError");
      return bundle;
    },
  },
  slate: {
    manifest: {
      id: "slate",
      colorScheme: "dark",
      surfaceMode: "solid",
      materialTierCap: 1,
      stagePreset: {
        ambient: "aurora",
        grain: true,
        parallax: true,
        lightFollow: true,
      },
      motionPreset: "calm",
      soundscapePreset: "studio",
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
  return getThemeManifest(id).colorScheme === "dark";
}

export interface MaterialTierOptions {
  reducedTransparency?: boolean;
  maxTier?: MaterialTier;
}

/** 计算当前运行时的有效材质降级档位：减弱透明强制归 0，其余受主题上限与外部预算共同约束。 */
export function resolveMaterialTier(
  manifest: ThemeManifest,
  options?: MaterialTierOptions,
): MaterialTier {
  if (options?.reducedTransparency) return 0;
  const budget = options?.maxTier ?? 2;
  return Math.min(manifest.materialTierCap, budget) as MaterialTier;
}
