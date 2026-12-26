import { createElement } from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { getThemeManifest, getThemePlugin, type ThemePlugin } from "../../theme";
import { useTheme } from "../../theme-context";
import { ThemeProvider } from "../../ThemeProvider";
import { renderWithProviders } from "../../../testing/render-with-providers";
import { Button } from "../../../components/base/Button";
import { Card } from "../../../components/base/Card";
import { AppShell } from "../../../layout/AppShell";
import { Sidebar } from "../../../layout/Sidebar";
import { Topbar } from "../../../layout/Topbar";
import { getSpring, readMotionPreset } from "../../../primitive/motion";
import { deriveRenderCapability } from "../../../primitive/render";
import {
  detectRefractionCapability,
  isChromiumBlink,
  LIQUID_REFRACT_FILTER_ID,
  resolveGlassMaterialTier,
} from "./refraction";
import { GlassStage } from "./GlassStage";
import { skins as glassSkins } from "./index";

const CHROME_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const SAFARI_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const FIREFOX_UA =
  "Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0";
const IOS_CHROME_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1";

function CeilingHarness() {
  const { materialTier, materialTierCeiling, setMaterialTierCeiling } = useTheme();
  return createElement(
    "div",
    null,
    createElement("output", { "data-testid": "tier" }, String(materialTier) + "|" + String(materialTierCeiling ?? "none")),
    createElement("button", { type: "button", onClick: () => setMaterialTierCeiling(1) }, "降级到Tier1"),
    createElement("button", { type: "button", onClick: () => setMaterialTierCeiling(0) }, "降级到Tier0"),
    createElement("button", { type: "button", onClick: () => setMaterialTierCeiling(null) }, "恢复上限"),
  );
}

describe("旗舰玻璃主题（Liquid Glass 2.0）：三级硬件自适应光学折射管线", () => {
  it("准确识别 Chromium Blink 引擎并排除 Safari / Firefox / iOS WebKit", () => {
    expect(isChromiumBlink({ userAgent: CHROME_UA })).toBe(true);
    expect(isChromiumBlink({ userAgent: "", userAgentDataBrands: [{ brand: "Chromium" }] })).toBe(true);
    expect(isChromiumBlink({ userAgent: SAFARI_UA })).toBe(false);
    expect(isChromiumBlink({ userAgent: FIREFOX_UA })).toBe(false);
    expect(isChromiumBlink({ userAgent: IOS_CHROME_UA })).toBe(false);
  });

  it("按能力与无障碍偏好返回 Tier 0 / 1 / 2，且永不依赖易误判的 backdrop-filter url @supports", () => {
    expect(
      detectRefractionCapability({
        userAgent: CHROME_UA,
        supportsBackdropBlur: true,
        hasSvgDisplacement: true,
        reducedTransparency: false,
        reducedMotion: false,
      }),
    ).toBe(2);

    expect(
      detectRefractionCapability({
        userAgent: SAFARI_UA,
        supportsBackdropBlur: true,
        hasSvgDisplacement: true,
      }),
    ).toBe(1);

    expect(
      detectRefractionCapability({
        userAgent: FIREFOX_UA,
        supportsBackdropBlur: true,
        hasSvgDisplacement: true,
      }),
    ).toBe(1);

    expect(
      detectRefractionCapability({
        userAgent: CHROME_UA,
        supportsBackdropBlur: true,
        hasSvgDisplacement: true,
        reducedMotion: true,
      }),
    ).toBe(1);

    expect(
      detectRefractionCapability({
        userAgent: CHROME_UA,
        supportsBackdropBlur: true,
        hasSvgDisplacement: false,
      }),
    ).toBe(1);

    expect(
      detectRefractionCapability({
        userAgent: CHROME_UA,
        supportsBackdropBlur: true,
        hasSvgDisplacement: true,
        reducedTransparency: true,
      }),
    ).toBe(0);

    expect(
      detectRefractionCapability({
        userAgent: CHROME_UA,
        supportsBackdropBlur: false,
        hasSvgDisplacement: true,
      }),
    ).toBe(0);
  });

  it("resolveGlassMaterialTier 与 ThemeProvider.setMaterialTierCeiling 支持性能守卫一键平滑降级", async () => {
    const blinkEnv = {
      userAgent: CHROME_UA,
      supportsBackdropBlur: true,
      hasSvgDisplacement: true,
    };
    expect(resolveGlassMaterialTier({ env: blinkEnv, ceiling: null })).toBe(2);
    expect(resolveGlassMaterialTier({ env: blinkEnv, ceiling: 1 })).toBe(1);
    expect(resolveGlassMaterialTier({ env: blinkEnv, ceiling: 0 })).toBe(0);

    const glassBase = getThemePlugin("glass");
    const mockBlinkPlugin: ThemePlugin = {
      manifest: glassBase.manifest,
      loadRuntime: async () => ({
        Stage: GlassStage,
        skins: glassSkins,
        probeMaterialTier: ({ reducedTransparency, reducedMotion }) =>
          detectRefractionCapability({ ...blinkEnv, reducedTransparency, reducedMotion }),
      }),
    };

    await renderWithProviders(
      <ThemeProvider
        forced="glass"
        resolvePlugin={() => mockBlinkPlugin}
        renderCapability={deriveRenderCapability({
          mainThreadWebGL: true,
          offscreenTransfer: true,
          cspAllowsWorker: true,
          workerWebGL: true,
          supportsBackdropBlur: true,
        })}
      >
        <CeilingHarness />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("tier").textContent).toBe("2|none");
      expect(document.documentElement.dataset.materialTier).toBe("2");
    });

    fireEvent.click(screen.getByRole("button", { name: "降级到Tier1" }));
    expect(screen.getByTestId("tier").textContent).toBe("1|1");
    expect(document.documentElement.dataset.materialTier).toBe("1");

    fireEvent.click(screen.getByRole("button", { name: "降级到Tier0" }));
    expect(screen.getByTestId("tier").textContent).toBe("0|0");
    expect(document.documentElement.dataset.materialTier).toBe("0");

    fireEvent.click(screen.getByRole("button", { name: "恢复上限" }));
    expect(screen.getByTestId("tier").textContent).toBe("2|none");
    expect(document.documentElement.dataset.materialTier).toBe("2");
  });
});

describe("旗舰玻璃主题：动态光场舞台、Tier C 皮肤与懒加载运行时包", () => {
  it("GlassStage 仅在 Tier 2 挂载轻量 SVG 液体折射滤镜，Tier 0 时关闭颗粒层，切离主题立即卸载", () => {
    const manifest = getThemeManifest("glass");
    const { container, rerender, unmount } = render(
      createElement(GlassStage, { manifest, materialTier: 2 }),
    );
    expect(container.querySelector("filter#" + LIQUID_REFRACT_FILTER_ID)).not.toBeNull();
    expect(container.querySelector('[data-part="glass-stage-grain"]')).not.toBeNull();

    rerender(createElement(GlassStage, { manifest, materialTier: 1 }));
    expect(container.querySelector("filter#" + LIQUID_REFRACT_FILTER_ID)).toBeNull();
    expect(container.querySelector('[data-part="glass-stage-grain"]')).not.toBeNull();

    rerender(createElement(GlassStage, { manifest, materialTier: 0 }));
    expect(container.querySelector("filter#" + LIQUID_REFRACT_FILTER_ID)).toBeNull();
    expect(container.querySelector('[data-part="glass-stage-grain"]')).toBeNull();

    unmount();
    expect(container.querySelector('[data-part="glass-stage"]')).toBeNull();
  });

  it("懒加载 glass 运行时包返回完整 ThemeRuntimeBundle，且不污染非 glass 主题", async () => {
    const glassPlugin = getThemePlugin("glass");
    expect(typeof glassPlugin.loadRuntime).toBe("function");
    expect(getThemePlugin("dark").loadRuntime).toBeUndefined();
    expect(getThemePlugin("light").loadRuntime).toBeUndefined();

    const loader = glassPlugin.loadRuntime;
    if (!loader) throw new Error('glass loadRuntime missing');
    const bundle = await loader(new AbortController().signal);
    expect(bundle.Stage).toBeDefined();
    expect(bundle.skins?.button).toBeDefined();
    expect(bundle.skins?.card).toBeDefined();
    expect(bundle.skins?.overlay).toBeDefined();
    expect(bundle.skins?.sidebarChrome).toBeDefined();
    expect(bundle.skins?.topbarChrome).toBeDefined();
    expect(typeof bundle.probeMaterialTier).toBe("function");
  });

  it("GlassSkins 完整保留 Button 点击、不可用拦截与 ARIA 语义，并正确接管壳层与卡片视觉壳", async () => {
    const onActive = vi.fn();
    const onBlocked = vi.fn();

    await renderWithProviders(
      <AppShell
        skipLabel="跳至主内容"
        sidebar={<Sidebar sections={[]} />}
        topbar={<Topbar scope="global" />}
        statusBar={<div>状态栏</div>}
      >
        <Card>
          <Button variant="primary" onClick={onActive}>立即执行</Button>
          <Button variant="secondary" unavailableReason="仅管理员可用" onClick={onBlocked}>受限操作</Button>
        </Card>
      </AppShell>,
      { theme: "glass" },
    );

    await waitFor(() => {
      expect(document.querySelector('[data-part="glass-stage"]')).not.toBeNull();
      expect(document.querySelector('[data-glass-skin="sidebar"]')).not.toBeNull();
      expect(document.querySelector('[data-glass-skin="topbar"]')).not.toBeNull();
      expect(document.querySelector('[data-glass-skin="card"]')).not.toBeNull();
    });

    const activeBtn = screen.getByRole("button", { name: "立即执行" });
    expect(activeBtn.getAttribute("data-glass-skin")).toBe("capsule");
    fireEvent.click(activeBtn);
    expect(onActive).toHaveBeenCalledTimes(1);

    const blockedBtn = screen.getByRole("button", { name: /受限操作/ });
    expect(blockedBtn.getAttribute("data-glass-skin")).toBe("capsule");
    expect(blockedBtn.getAttribute("aria-disabled")).toBe("true");
    expect(blockedBtn.getAttribute("aria-describedby")).toBeTruthy();
    fireEvent.click(blockedBtn);
    expect(onBlocked).not.toHaveBeenCalled();
  });

  it("glass-pack.css 严格收口在 @layer theme-override，零 [data-theme] 与 !important，且不对内容面板施加折射滤镜", () => {
    const css = readFileSync(join(import.meta.dirname, "glass-pack.css"), "utf8");
    expect(css).toContain("@layer theme-override");
    expect(css).not.toMatch(/\[data-theme=/);
    expect(css).not.toContain("!important");
    expect(css).toContain("url(#aircreach-liquid-refract)");
    const cssNoComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(cssNoComments).not.toMatch(/\[data-surface=/);
    const panelTokenLine = css.match(/--panel-backdrop-filter:[^;]+;/)?.[0] ?? "";
    expect(panelTokenLine).toContain("blur(");
    expect(panelTokenLine).not.toContain("url(#aircreach-liquid-refract)");
  });

  it("fluid 动效性格预设返回更柔和的流体弹簧参数", () => {
    document.documentElement.dataset.motionPreset = "fluid";
    expect(readMotionPreset()).toBe("fluid");
    const fluidStage = getSpring("stage") as { stiffness: number; damping: number };
    const crispStage = getSpring("stage", "crisp") as { stiffness: number; damping: number };
    expect(fluidStage.stiffness).toBeLessThan(crispStage.stiffness);
    act(() => {
      document.documentElement.dataset.motionPreset = "crisp";
    });
  });
});
