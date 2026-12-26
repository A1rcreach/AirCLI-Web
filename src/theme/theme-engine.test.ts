import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import {
  applyTheme,
  DEFAULT_THEME,
  getThemeManifest,
  getThemePlugin,
  isDarkTheme,
  listThemeManifests,
  REDUCED_TRANSPARENCY_QUERY,
  resolveMaterialTier,
  themeFromSetting,
  THEMES,
} from "./theme";
import { useTheme } from "./theme-context";
import { renderWithProviders } from "../testing/render-with-providers";
import { deriveRenderCapability, resetRenderCapabilityCache } from "../primitive/render";

function ThemeProbe() {
  const { theme, manifest, materialTier } = useTheme();
  return createElement(
    "output",
    { "data-testid": "probe" },
    `${theme}|${manifest.surfaceMode}|${manifest.stagePreset.ambient}|${materialTier}`,
  );
}

describe("主题引擎内核（ThemeManifest / ThemePlugin）", () => {
  it("注册表完整覆盖全部主题且清单契约有效", () => {
    const manifests = listThemeManifests();
    expect(manifests.map((m) => m.id)).toEqual([...THEMES]);

    for (const id of THEMES) {
      const plugin = getThemePlugin(id);
      const manifest = getThemeManifest(id);
      expect(plugin.manifest).toBe(manifest);
      expect(["dark", "light"]).toContain(manifest.colorScheme);
      expect(["solid", "frosted", "refractive"]).toContain(manifest.surfaceMode);
      expect([0, 1, 2]).toContain(manifest.materialTierCap);
      expect(["aurora", "daylight", "none"]).toContain(manifest.stagePreset.ambient);
      expect(["crisp", "fluid", "calm"]).toContain(manifest.motionPreset);
      expect(["studio", "glass", "muted"]).toContain(manifest.soundscapePreset);
      expect(isDarkTheme(id)).toBe(manifest.colorScheme === "dark");
    }

    expect(isDarkTheme("dark")).toBe(true);
    expect(isDarkTheme("violet")).toBe(true);
    expect(isDarkTheme("slate")).toBe(true);
    expect(isDarkTheme("light")).toBe(false);
    expect(isDarkTheme("glass")).toBe(false);
  });

  it("themeFromSetting 正确解析 system、合法主题与未知回退", () => {
    expect(themeFromSetting("system", true)).toBe("dark");
    expect(themeFromSetting("system", false)).toBe("light");
    expect(themeFromSetting("glass", true)).toBe("glass");
    expect(themeFromSetting("unknown-theme", false)).toBe(DEFAULT_THEME);
  });

  it("applyTheme 将全部语义属性同步写入根元素 dataset", () => {
    const root = document.documentElement;
    const applied = applyTheme("glass", root, { reducedTransparency: false });
    expect(applied.manifest.id).toBe("glass");
    expect(applied.materialTier).toBe(2);
    expect(root.dataset.theme).toBe("glass");
    expect(root.dataset.colorScheme).toBe("light");
    expect(root.dataset.surfaceMode).toBe("refractive");
    expect(root.dataset.stage).toBe("daylight");
    expect(root.dataset.motionPreset).toBe("fluid");
    expect(root.dataset.soundscapePreset).toBe("glass");
    expect(root.dataset.materialTier).toBe("2");

    const darkApplied = applyTheme("dark", root, { reducedTransparency: false });
    expect(darkApplied.manifest.colorScheme).toBe("dark");
    expect(root.dataset.theme).toBe("dark");
    expect(root.dataset.colorScheme).toBe("dark");
    expect(root.dataset.surfaceMode).toBe("solid");
    expect(root.dataset.stage).toBe("aurora");
    expect(root.dataset.motionPreset).toBe("crisp");
  });

  it("prefers-reduced-transparency 或外部档位预算约束时降级到 Tier 0", () => {
    const glass = getThemeManifest("glass");
    expect(resolveMaterialTier(glass, { reducedTransparency: true })).toBe(0);
    expect(resolveMaterialTier(glass, { reducedTransparency: false, maxTier: 0 })).toBe(0);
    expect(resolveMaterialTier(glass, { reducedTransparency: false, maxTier: 1 })).toBe(1);
    expect(resolveMaterialTier(glass, { reducedTransparency: false, maxTier: 2 })).toBe(2);

    const root = document.documentElement;
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
      matches: query === REDUCED_TRANSPARENCY_QUERY,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    }) as MediaQueryList);

    const state = applyTheme("glass", root);
    expect(state.materialTier).toBe(0);
    expect(root.dataset.materialTier).toBe("0");
  });

  it("ThemeProvider 同步 html 属性并响应 prefers-reduced-transparency 变更", async () => {
    let reduced = false;
    const listeners = new Set<() => void>();
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
      matches: query === REDUCED_TRANSPARENCY_QUERY ? reduced : false,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener(_ev: string, fn: () => void) {
        if (query === REDUCED_TRANSPARENCY_QUERY) listeners.add(fn);
      },
      removeEventListener(_ev: string, fn: () => void) {
        listeners.delete(fn);
      },
      dispatchEvent: () => false,
    }) as unknown as MediaQueryList);

    await renderWithProviders(createElement(ThemeProbe), { theme: "glass" });

    expect(screen.getByTestId("probe").textContent).toBe("glass|refractive|daylight|1");
    expect(document.documentElement.dataset.surfaceMode).toBe("refractive");
    expect(document.documentElement.dataset.stage).toBe("daylight");
    expect(document.documentElement.dataset.materialTier).toBe("1");

    act(() => {
      reduced = true;
      for (const fn of listeners) fn();
    });

    expect(screen.getByTestId("probe").textContent).toBe("glass|refractive|daylight|0");
    expect(document.documentElement.dataset.materialTier).toBe("0");
  });
});

describe("渲染能力对象驱动主题材质上限（Tier 0/1/2）", () => {
  it("不可变 RenderCapability.maxMaterialTier 作为硬件侧上限约束 ThemeProvider 的有效 materialTier", async () => {
    const tier0Cap = deriveRenderCapability({
      mainThreadWebGL: false,
      offscreenTransfer: false,
      cspAllowsWorker: false,
      workerWebGL: false,
      supportsBackdropBlur: false,
    });
    expect(tier0Cap.maxMaterialTier).toBe(0);

    resetRenderCapabilityCache(tier0Cap);
    try {
      await renderWithProviders(createElement(ThemeProbe), { theme: "dark" });
      expect(screen.getByTestId("probe").textContent).toBe("dark|solid|aurora|0");
      expect(document.documentElement.dataset.materialTier).toBe("0");
    } finally {
      resetRenderCapabilityCache(null);
    }
  });
});

import { appearancePrefsStore, isAppearanceThemeChoice, patchAppearancePrefs, resetAppearancePrefs } from "../primitive/appearance-prefs";
import { resolveAuroraTheme, AURORA_PALETTES } from "../primitive/shader/auroraPalettes";

describe("Batch A 单一真相源与全主题回归", () => {
  it("appearancePrefs 完整支持全量 THEMES（含 violet/slate/lumen）与 system", () => {
    for (const t of [...THEMES, "system"] as const) {
      expect(isAppearanceThemeChoice(t)).toBe(true);
      patchAppearancePrefs({ theme: t });
      expect(appearancePrefsStore.get().theme).toBe(t);
    }
    expect(isAppearanceThemeChoice("unknown-theme")).toBe(false);
    resetAppearancePrefs();
  });

  it("auroraPalettes 与 resolveAuroraTheme 覆盖全量 THEMES（含 lumen）", () => {
    for (const t of THEMES) {
      expect(AURORA_PALETTES[t]).toBeDefined();
      expect(resolveAuroraTheme(t)).toBe(t);
    }
  });
});
