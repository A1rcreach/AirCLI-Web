import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import {
  AURORA_FRAGMENT_SHADER,
  AURORA_PALETTES,
  AURORA_VERTEX_SHADER,
  AuroraWebGLRenderer,
  resolveAuroraTheme,
} from "./index";
import { AuroraShaderStage } from "../../components/visual/AuroraShaderStage";

describe("原生 GLSL 流体极光着色器与安全降级", () => {
  it("五套主题均配置完整归一化调色板与暗/浅混合模式标志", () => {
    expect(resolveAuroraTheme("dark")).toBe("dark");
    expect(resolveAuroraTheme("light")).toBe("light");
    expect(resolveAuroraTheme("glass")).toBe("glass");
    expect(resolveAuroraTheme("unknown")).toBe("dark");

    expect(AURORA_PALETTES.dark.lightMode).toBe(0);
    expect(AURORA_PALETTES.light.lightMode).toBe(1);
    expect(AURORA_PALETTES.glass.lightMode).toBe(1);
    expect(AURORA_VERTEX_SHADER).toContain("gl_Position");
    expect(AURORA_FRAGMENT_SHADER).toContain("u_lightMode");
    expect(AURORA_FRAGMENT_SHADER).toContain("fbm");
  });

  it("lumen 作为 dark 的光学 A/B 对照主题，与 dark 共用同一份极光调色板", () => {
    expect(AURORA_PALETTES.lumen).toBe(AURORA_PALETTES.dark);
  });

  it("无 WebGL 环境（如 jsdom）时静默返回 null，不抛异常", () => {
    const canvas = document.createElement("canvas");
    expect(AuroraWebGLRenderer.create(canvas, "dark")).toBeNull();
  });

  it("AuroraShaderStage 在无 WebGL 环境优雅回落为 fallback 且不报错", () => {
    const { container } = render(<AuroraShaderStage />);
    const stage = container.querySelector('[data-part="aurora-shader"]');
    expect(stage).not.toBeNull();
    expect(stage?.getAttribute("data-render-strategy")).toBe("css-silk");
    expect(stage?.getAttribute("aria-hidden")).toBe("true");
  });
});
