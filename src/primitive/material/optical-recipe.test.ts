import { describe, expect, it } from "vitest";
import { THEMES } from "../theme/names";
import {
  OPTICAL_RECIPES,
  defineOpticalRecipe,
  diagnoseOpticalRecipe,
  getOpticalRecipe,
  validateOpticalRecipeStructure,
} from "./optical-recipe";

describe("TS OpticalRecipe 单一真相源与非阻塞光学诊断", () => {
  it("全站全部内置主题均已在 OPTICAL_RECIPES 注册且通过结构完整性校验", () => {
    for (const theme of THEMES) {
      const recipe = getOpticalRecipe(theme);
      expect(recipe.id).toBe(theme);
      expect(validateOpticalRecipeStructure(recipe)).toEqual([]);
    }
    expect(getOpticalRecipe(undefined).id).toBe("dark");
  });

  it("结构校验拦下跨通道令牌串台与已退场补丁令牌", () => {
    const broken = defineOpticalRecipe({
      ...OPTICAL_RECIPES.dark,
      channels: {
        ...OPTICAL_RECIPES.dark.channels,
        "substrate-refraction": {
          ...OPTICAL_RECIPES.dark.channels["substrate-refraction"],
          tokens: ["--card-bg", "--lumen-fresnel-edge", "--overlay-shadow"],
        },
      },
    });
    const errors = validateOpticalRecipeStructure(broken);
    expect(errors.some((e) => e.includes("已退场补丁令牌"))).toBe(true);
    expect(errors.some((e) => e.includes("违反单通道所有权"))).toBe(true);
  });

  it("diagnoseOpticalRecipe 对霓虹外发光/硬朗描边/低对比度实验主题只输出非阻塞 info/hint，绝不报错阻断", () => {
    const neonExperimental = diagnoseOpticalRecipe({
      colorScheme: "dark",
      canvas: "#0a0a12",
      ink: "#6d7494",
      rim: "rgba(0, 255, 255, 0.85)",
      glow: "rgba(255, 0, 200, 0.65)",
      blurPx: 36,
    });
    expect(neonExperimental.length).toBeGreaterThanOrEqual(3);
    for (const diag of neonExperimental) {
      expect(["info", "hint"]).toContain(diag.severity);
      expect(diag.message.zh.length).toBeGreaterThan(0);
      expect(diag.message.en.length).toBeGreaterThan(0);
    }
    expect(neonExperimental.some((d) => d.code === "dark-glow-intensity")).toBe(true);
    expect(neonExperimental.some((d) => d.code === "rim-visibility")).toBe(true);
    expect(neonExperimental.some((d) => d.code === "backdrop-budget")).toBe(true);
  });

  it("对内置主题配方也可直接运行 diagnoseOpticalRecipe", () => {
    for (const theme of THEMES) {
      const diags = diagnoseOpticalRecipe(OPTICAL_RECIPES[theme]);
      expect(diags.some((d) => d.code === "contrast-estimate")).toBe(true);
      for (const d of diags) {
        expect(["info", "hint"]).toContain(d.severity);
      }
    }
  });
});
