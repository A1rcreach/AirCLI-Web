import { describe, expect, it, vi } from "vitest";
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
  it("三套主题均配置完整归一化调色板与暗/浅混合模式标志", () => {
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

  it("AURORA_PALETTES 与 THEMES 严格 1:1 对齐，仅覆盖 light / dark / glass", () => {
    expect(Object.keys(AURORA_PALETTES).sort()).toEqual(["dark", "glass", "light"]);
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
  it("setTheme 在渲染循环运行中亦无条件立即 renderFrame，确保 View Transition 快照不拍到旧色板", () => {
    const drawArrays = vi.fn();
    const glStub = {
      VERTEX_SHADER: 0x8b31,
      FRAGMENT_SHADER: 0x8b30,
      COMPILE_STATUS: 0x8b81,
      LINK_STATUS: 0x8b82,
      ARRAY_BUFFER: 0x8892,
      STATIC_DRAW: 0x88e4,
      FLOAT: 0x1406,
      TRIANGLES: 0x0004,
      createShader: () => ({}),
      shaderSource: vi.fn(),
      compileShader: vi.fn(),
      getShaderParameter: () => true,
      createProgram: () => ({}),
      attachShader: vi.fn(),
      linkProgram: vi.fn(),
      getProgramParameter: () => true,
      deleteShader: vi.fn(),
      deleteProgram: vi.fn(),
      createBuffer: () => ({}),
      deleteBuffer: vi.fn(),
      bindBuffer: vi.fn(),
      bufferData: vi.fn(),
      getAttribLocation: () => 0,
      enableVertexAttribArray: vi.fn(),
      vertexAttribPointer: vi.fn(),
      getUniformLocation: () => ({}),
      useProgram: vi.fn(),
      uniform1f: vi.fn(),
      uniform2f: vi.fn(),
      uniform3f: vi.fn(),
      viewport: vi.fn(),
      drawArrays,
      getExtension: () => null,
    };
    const canvas = {
      width: 320,
      height: 180,
      getContext: () => glStub,
    } as unknown as HTMLCanvasElement;
    // 注意：仅测试文件内构造最小 WebGL 桩，生产代码零 as unknown as
    const renderer = AuroraWebGLRenderer.create(canvas, "dark");
    expect(renderer).not.toBeNull();
    if (!renderer) return;

    renderer.start();
    expect(renderer.isRunning()).toBe(true);
    drawArrays.mockClear();

    renderer.setTheme("light");
    expect(drawArrays).toHaveBeenCalledTimes(1);
    renderer.dispose();
  });
});
