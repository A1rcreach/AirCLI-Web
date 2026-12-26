import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  compareLayerPrecedence,
  cssMaterialBackend,
  ESCAPE_HATCH_CHANNELS,
  LAYER_PRECEDENCE,
  MaterialBackendRegistry,
  OPTICAL_CHANNEL_OWNERSHIP,
  OPTICAL_CHANNELS,
  OPTICAL_SURFACE_TIERS,
  OPTICAL_TIER_TOKENS,
  RETIRED_OPTICAL_PATCH_TOKENS,
  svgRefractMaterialBackend,
  type MaterialBackend,
  type MaterialBackendContext,
  type MaterialRecipe,
} from "./index";

const baseCtx: MaterialBackendContext = {
  theme: "dark",
  surfaceMode: "frosted",
  materialTier: 1,
  reducedTransparency: false,
  reducedMotion: false,
};

const srcRoot = resolve(import.meta.dirname, "../..");

describe("src/primitive/material 材质契约与策略注册表", () => {
  it("MaterialRecipe<R> 在编译期严格隔离表面角色变量", () => {
    const panelRecipe: MaterialRecipe<"panel"> = {
      "--panel-bg": "var(--color-bg-surface)",
      "--panel-blur": "var(--surface-blur)",
    };
    const overlayRecipe: MaterialRecipe<"overlay"> = {
      "--overlay-bg": "rgb(14 16 24 / 0.62)",
      "--overlay-rim": "linear-gradient(150deg, #fff, transparent)",
    };
    // @ts-expect-error 编译期禁止给 panel 误塞 overlay 变量
    const badPanel: MaterialRecipe<"panel"> = { "--overlay-bg": "#000" };
    // @ts-expect-error 编译期禁止给 scrim 塞入不存在的 rim 变量
    const badScrim: MaterialRecipe<"scrim"> = { "--scrim-rim": "none" };

    expect(panelRecipe["--panel-bg"]).toBeDefined();
    expect(overlayRecipe["--overlay-bg"]).toBeDefined();
    expect(badPanel).toBeDefined();
    expect(badScrim).toBeDefined();
  });

  it("5 级唯一层叠仲裁顺序与 6 支正交逃生口完整无缺", () => {
    expect(LAYER_PRECEDENCE).toEqual([
      "tokens",
      "theme-override",
      "backend-degrade",
      "escape-hatch",
      "studio-hotpatch",
    ]);
    expect(compareLayerPrecedence("studio-hotpatch", "escape-hatch")).toBeGreaterThan(0);
    expect(compareLayerPrecedence("theme-override", "tokens")).toBeGreaterThan(0);
    expect(ESCAPE_HATCH_CHANNELS).toEqual([
      "material",
      "tokens",
      "stage",
      "motion",
      "skin",
      "bypass",
    ]);
  });

  it("原子切换顺序：先 canActivate + mount 成功，再卸载旧后端；失败时旧后端保持完整活跃", async () => {
    const root = document.createElement("div");
    const order: string[] = [];

    const first: MaterialBackend = {
      id: "css",
      canActivate: () => true,
      mount: () => {
        order.push("css:mount");
      },
      unmount: () => {
        order.push("css:unmount");
      },
      applyThemeVars: () => {},
      applyScopePatch: () => () => {},
    };

    const failingSecond: MaterialBackend = {
      id: "svg-refract",
      canActivate: () => true,
      mount: async () => {
        order.push("svg:mount-fail");
        throw new Error("GPU filter failed");
      },
      unmount: () => {
        order.push("svg:unmount");
      },
      applyThemeVars: () => {},
      applyScopePatch: () => () => {},
    };

    const registry = new MaterialBackendRegistry([first, failingSecond]);
    expect(await registry.activate("css", root, baseCtx)).toBe(true);
    expect(registry.getActive()?.id).toBe("css");

    // 切换到会抛错的新后端：不得卸载旧后端
    expect(await registry.activate("svg-refract", root, baseCtx)).toBe(false);
    expect(registry.getActive()?.id).toBe("css");
    expect(order).toEqual(["css:mount", "svg:mount-fail"]);

    // 替换为成功的 svg-refract：必须先 mount 新后端，再 unmount 旧后端
    const okSecond: MaterialBackend = {
      ...failingSecond,
      mount: () => {
        order.push("svg:mount-ok");
      },
    };
    registry.register(okSecond);
    expect(await registry.activate("svg-refract", root, baseCtx)).toBe(true);
    expect(registry.getActive()?.id).toBe("svg-refract");
    expect(order).toEqual(["css:mount", "svg:mount-fail", "svg:mount-ok", "css:unmount"]);
  });

  it("svgRefractMaterialBackend 在非 refractive 或减弱透明时拒绝激活", () => {
    expect(svgRefractMaterialBackend.canActivate(baseCtx)).toBe(false);
    expect(
      svgRefractMaterialBackend.canActivate({
        ...baseCtx,
        theme: "glass",
        surfaceMode: "refractive",
        materialTier: 2,
        reducedTransparency: true,
      }),
    ).toBe(false);
    expect(
      svgRefractMaterialBackend.canActivate({
        ...baseCtx,
        theme: "glass",
        surfaceMode: "refractive",
        materialTier: 2,
        reducedTransparency: false,
      }),
    ).toBe(true);
  });

  it("applyScopePatch 与 escapeHatch 租约具备严格对称幂等清理", () => {
    const el = document.createElement("div");
    el.style.setProperty("--panel-bg", "rgb(1 2 3)");

    const cleanup = cssMaterialBackend.applyScopePatch(el, "audit-drawer", {
      "--panel-bg": "rgb(9 9 9)",
      "--panel-blur": "20px",
    });
    expect(el.style.getPropertyValue("--panel-bg")).toBe("rgb(9 9 9)");
    expect(el.style.getPropertyValue("--panel-blur")).toBe("20px");
    expect(el.dataset.materialPatchOwner).toBe("audit-drawer");

    cleanup();
    cleanup(); // 幂等
    expect(el.style.getPropertyValue("--panel-bg")).toBe("rgb(1 2 3)");
    expect(el.style.getPropertyValue("--panel-blur")).toBe("");
    expect(el.dataset.materialPatchOwner).toBeUndefined();

    const registry = new MaterialBackendRegistry();
    const spy = vi.fn();
    const lease = registry.acquireEscapeHatch("material", "custom-panel", spy);
    expect(registry.getActiveLeases()).toHaveLength(1);
    lease.release();
    lease.release();
    expect(spy).toHaveBeenCalledOnce();
    expect(registry.getActiveLeases()).toHaveLength(0);
  });
});

describe("5 通道单一所有权语义表面光学管线契约与回归守卫", () => {
  const tokensCss = readFileSync(resolve(srcRoot, "styles/tokens.css"), "utf8");
  const materialsCss = readFileSync(resolve(srcRoot, "styles/materials.css"), "utf8");
  const darkOpticalCss = readFileSync(resolve(srcRoot, "styles/dark-optical.css"), "utf8");
  const tokenSchemaTs = readFileSync(resolve(srcRoot, "layout/theme-lab/token-schema.ts"), "utf8");

  it("5 条光学通道与三级前景表面契约完整，所有消费令牌在 tokens.css 声明并由 materials.css 消费", () => {
    expect(OPTICAL_CHANNELS).toEqual([
      "substrate-refraction",
      "darkened-contact",
      "specular-catchlight",
      "inner-thickness",
      "surface-tiering",
    ]);
    expect(OPTICAL_SURFACE_TIERS).toEqual(["panel", "elevated", "overlay"]);

    for (const ch of OPTICAL_CHANNELS) {
      const spec = OPTICAL_CHANNEL_OWNERSHIP[ch];
      expect(spec.id).toBe(ch);
      expect(spec.tokens.length).toBeGreaterThan(0);
      expect(spec.owner.length).toBeGreaterThan(0);
    }

    for (const tier of OPTICAL_SURFACE_TIERS) {
      for (const tok of OPTICAL_TIER_TOKENS[tier]) {
        expect(tokensCss, `tokens.css 缺少 ${tier} 令牌 ${tok}`).toContain(`${tok}:`);
        expect(materialsCss, `materials.css 未消费 ${tier} 令牌 ${tok}`).toContain(`var(${tok})`);
      }
    }
  });

  it("已清退的旧多头光学补丁令牌彻底归零，dark-optical.css 不得叠写 box-shadow", () => {
    const strippedDarkOptical = darkOpticalCss.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const retired of RETIRED_OPTICAL_PATCH_TOKENS) {
      expect(darkOpticalCss, `dark-optical.css 残留废弃令牌 ${retired}`).not.toContain(retired);
      expect(tokensCss, `tokens.css 残留废弃令牌 ${retired}`).not.toContain(retired);
      expect(tokenSchemaTs, `token-schema.ts 残留废弃令牌 ${retired}`).not.toContain(retired);
    }
    // 禁止私自对语义表面覆写 box-shadow 属性（必须走 --panel-*/--elevated-* 令牌）
    expect(strippedDarkOptical).not.toMatch(/(?:^|[\s;{])box-shadow\s*:/m);
  });

  it("dark 5 通道光学配方满足克制高光、高饱和折射与 panel < elevated < overlay 空间层级分权", () => {
    const darkBlock = tokensCss.slice(
      tokensCss.indexOf('[data-theme="dark"] {'),
      tokensCss.indexOf('[data-theme="light"] {'),
    );
    const panelRim = darkBlock.match(/--border-gradient-card-stop-1:\s*rgb\(255 255 255 \/ ([0-9.]+)\)/);
    const elevatedRim = darkBlock.match(/--border-gradient-elevated:[\s\S]*?rgb\(255 255 255 \/ ([0-9.]+)\)/);
    const overlayRim = darkBlock.match(/--overlay-rim:[\s\S]*?rgb\(255 255 255 \/ ([0-9.]+)\)/);
    expect(panelRim?.[1]).toBeDefined();
    expect(elevatedRim?.[1]).toBeDefined();
    expect(overlayRim?.[1]).toBeDefined();

    const pAlpha = Number(panelRim?.[1]);
    const eAlpha = Number(elevatedRim?.[1]);
    const oAlpha = Number(overlayRim?.[1]);
    expect(pAlpha).toBeLessThanOrEqual(0.32);
    expect(pAlpha).toBeLessThan(eAlpha);
    expect(eAlpha).toBeLessThan(oAlpha);

    const panelSat = darkBlock.match(/--dark-panel-saturate:\s*(\d+)%/);
    const elevatedSat = darkBlock.match(/--dark-elevated-saturate:\s*(\d+)%/);
    expect(Number(panelSat?.[1])).toBeGreaterThanOrEqual(172);
    expect(Number(elevatedSat?.[1])).toBeGreaterThanOrEqual(172);
  });
});
