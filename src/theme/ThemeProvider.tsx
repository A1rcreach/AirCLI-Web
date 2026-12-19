import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useSetSetting, useSettingsState, useSettingValue } from "../settings";
import { patchAppearancePrefs, useAppearancePrefs, type AppearanceThemeChoice } from "./appearance-prefs";
import {
  applyTheme,
  DEFAULT_THEME,
  getThemePlugin,
  REDUCED_MOTION_QUERY,
  REDUCED_TRANSPARENCY_QUERY,
  resolveMaterialTier,
  systemPrefersReducedMotion,
  systemPrefersReducedTransparency,
  themeFromSetting,
  type MaterialTier,
  type ThemeName,
  type ThemePlugin,
} from "./theme";
import { preloadThemeRuntime, useThemeRuntime } from "./runtime-loader";
import { getRenderCapability, type RenderCapability } from "../primitive/render";
import {
  defaultThemeTransitionOrchestrator,
  type ThemeTransitionOrchestrator,
} from "../primitive/theme";
import { ThemeContext, type ThemeSetting, type ThemeSwitchOptions } from "./theme-context";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribeMedia(queryString: string) {
  return (listener: () => void): (() => void) => {
    const query = globalThis.matchMedia?.(queryString);
    query?.addEventListener("change", listener);
    return () => query?.removeEventListener("change", listener);
  };
}

const subscribeDark = subscribeMedia(DARK_QUERY);
const subscribeReducedTransparency = subscribeMedia(REDUCED_TRANSPARENCY_QUERY);
const subscribeReducedMotion = subscribeMedia(REDUCED_MOTION_QUERY);

/** 系统偏好是深色（取不到偏好时按深色，与默认主题 dark 一致）。 */
const systemPrefersDark = (): boolean => globalThis.matchMedia?.(DARK_QUERY).matches ?? true;

export interface ThemeProviderProps {
  children: ReactNode;
  forced?: ThemeName;
  /** 可选插件解析器（默认读取集中式注册表，供隔离单测注入自定义异步运行时插件）。 */
  resolvePlugin?: (id: ThemeName) => ThemePlugin;
  /** 可选初始材质档位天花板（供测试或性能守卫预置）。 */
  initialMaterialTierCeiling?: MaterialTier | null;
  /** 可选注入不可变渲染能力对象（缺省读取启动期缓存单例）。 */
  renderCapability?: RenderCapability;
  /** 可选注入主题切换编排器（缺省使用全局单例）。 */
  transitionOrchestrator?: ThemeTransitionOrchestrator;
}

/**
 * 主题状态来自配置项 ui.theme（服务端同步、本地缓存由设置模块负责）：取值 system / light / dark / glass / violet / slate，
 * system 跟随系统的深浅色偏好；同时监听 prefers-reduced-transparency 与 prefers-reduced-motion 驱动材质降级档位，
 * 并通过 ThemeTransitionOrchestrator 编排零 FOUC、零布局跳动的分层极光丝绸主题切换。
 */
export function ThemeProvider({
  children,
  forced,
  resolvePlugin = getThemePlugin,
  initialMaterialTierCeiling = null,
  renderCapability: providedCapability,
  transitionOrchestrator = defaultThemeTransitionOrchestrator,
}: ThemeProviderProps) {
  const settingsState = useSettingsState();
  const rawSetting = String(useSettingValue("ui.theme", DEFAULT_THEME));
  const localPrefs = useAppearancePrefs();
  const setting = settingsState.status === "live" ? rawSetting : (localPrefs.theme ?? rawSetting);
  const setSetting = useSetSetting();
  const dark = useSyncExternalStore(subscribeDark, systemPrefersDark);
  const reducedTransparency = useSyncExternalStore(
    subscribeReducedTransparency,
    systemPrefersReducedTransparency,
  );
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    systemPrefersReducedMotion,
  );
  const [materialTierCeiling, setMaterialTierCeiling] = useState<MaterialTier | null>(
    initialMaterialTierCeiling,
  );

  const theme = forced ?? themeFromSetting(setting, dark);
  const plugin = resolvePlugin(theme);
  const manifest = plugin.manifest;
  const runtime = useThemeRuntime(plugin);

  // 带懒加载运行时的主题在运行时包就绪前最高先渲染到 Tier 1，避免 SVG 折射滤镜未挂载时提前触发 url(#...)
  const runtimeTierCap: MaterialTier = runtime?.probeMaterialTier
    ? runtime.probeMaterialTier({ reducedTransparency, reducedMotion })
    : plugin.loadRuntime && !runtime
      ? (Math.min(manifest.materialTierCap, 1) as MaterialTier)
      : manifest.materialTierCap;

  const renderCapability = providedCapability ?? getRenderCapability();
  const capabilityCappedTier = Math.min(runtimeTierCap, renderCapability.maxMaterialTier) as MaterialTier;
  const effectiveMaxTier: MaterialTier =
    materialTierCeiling === null
      ? capabilityCappedTier
      : (Math.min(capabilityCappedTier, materialTierCeiling) as MaterialTier);

  const materialTier = resolveMaterialTier(manifest, {
    reducedTransparency,
    maxTier: effectiveMaxTier,
  });

  useLayoutEffect(() => {
    applyTheme(theme, document.documentElement, {
      reducedTransparency,
      maxTier: effectiveMaxTier,
    });
  }, [theme, reducedTransparency, effectiveMaxTier]);

  const orchestratorRef = useRef(transitionOrchestrator);
  orchestratorRef.current = transitionOrchestrator;
  useEffect(() => {
    return () => {
      orchestratorRef.current.cancelActive();
    };
  }, []);

  const themeSetting: ThemeSetting = forced ?? (setting === "system" ? "system" : theme);

  const value = useMemo(() => {
    const commitSetting = (next: ThemeSetting, targetTheme: ThemeName) => {
      const targetPlugin = resolvePlugin(targetTheme);
      const targetCap = Math.min(
        targetPlugin.manifest.materialTierCap,
        renderCapability.maxMaterialTier,
        materialTierCeiling ?? 2,
      ) as MaterialTier;

      const persistAndApply = () => {
        if (next === "system" || next === "dark" || next === "light" || next === "glass") {
          patchAppearancePrefs({ theme: next as AppearanceThemeChoice });
        }
        applyTheme(targetTheme, document.documentElement, {
          reducedTransparency,
          maxTier: targetCap,
        });
        void setSetting("ui.theme", next).catch(() => undefined);
      };

      try {
        flushSync(persistAndApply);
      } catch {
        persistAndApply();
      }
    };

    const setThemeSetting = (next: ThemeSetting, options?: ThemeSwitchOptions) => {
      const targetTheme = themeFromSetting(next, dark);
      if (targetTheme === theme) {
        if (next === "system" || next === "dark" || next === "light" || next === "glass") {
          patchAppearancePrefs({ theme: next as AppearanceThemeChoice });
        }
        void setSetting("ui.theme", next).catch(() => undefined);
        return;
      }

      const targetPlugin = resolvePlugin(targetTheme);
      void orchestratorRef.current.transition(
        {
          fromTheme: theme,
          toTheme: targetTheme,
          origin: options?.origin,
          prepare: targetPlugin.loadRuntime
            ? async () => {
                await preloadThemeRuntime(targetPlugin);
              }
            : undefined,
          commit: () => commitSetting(next, targetTheme),
        },
        {
          reducedMotion: reducedMotion || document.documentElement.dataset.motion === "reduce",
          capability: renderCapability,
          materialTierCeiling,
        },
      );
    };

    return {
      theme,
      themeSetting,
      manifest,
      materialTier,
      renderCapability,
      materialTierCeiling,
      runtime,
      setTheme: (next: ThemeName, options?: ThemeSwitchOptions) => setThemeSetting(next, options),
      setThemeSetting,
      setMaterialTierCeiling,
    };
  }, [
    theme,
    themeSetting,
    manifest,
    materialTier,
    renderCapability,
    materialTierCeiling,
    runtime,
    setSetting,
    resolvePlugin,
    dark,
    reducedTransparency,
    reducedMotion,
  ]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
