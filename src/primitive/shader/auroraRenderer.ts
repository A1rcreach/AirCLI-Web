import type { AuroraQualityParams } from "../render/types";
import { AURORA_FRAGMENT_SHADER, AURORA_VERTEX_SHADER } from "./auroraFragment";
import { AURORA_PALETTES, resolveAuroraTheme, type AuroraPalette, type AuroraThemeName } from "./auroraPalettes";

/** 静态帧默认时间点：选取丝绸折痕与冷暖高光最具张力的一帧用于减弱动态模式 */
export const STATIC_HERO_FRAME_SEC = 4.6;

/** v15 含解析式锐利丝带锋线，0.85× 逻辑分辨率既保证锋线锐利清晰，又保持低 GPU 填充开销 */
const SHADER_RENDER_SCALE = 0.65;
const MAX_SHADER_DIM = 1024;

/** 目标帧间隔（~48fps 流体背景已丝滑无感，显著降低笔记本功耗） */
const DEFAULT_MAX_FPS = 48;

const DEFAULT_QUALITY: AuroraQualityParams = { renderScale: 1, detail: 1, maxFps: DEFAULT_MAX_FPS };

interface UniformHandles {
  time: WebGLUniformLocation | null;
  resolution: WebGLUniformLocation | null;
  bg: WebGLUniformLocation | null;
  c1: WebGLUniformLocation | null;
  c2: WebGLUniformLocation | null;
  c3: WebGLUniformLocation | null;
  c4: WebGLUniformLocation | null;
  c5: WebGLUniformLocation | null;
  c6: WebGLUniformLocation | null;
  lightMode: WebGLUniformLocation | null;
  intensity: WebGLUniformLocation | null;
  detail: WebGLUniformLocation | null;
}

export type ShaderCanvasTarget = HTMLCanvasElement | OffscreenCanvas;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, AURORA_VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, AURORA_FRAGMENT_SHADER);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function acquireContext(canvas: ShaderCanvasTarget): WebGLRenderingContext | null {
  const attrs: WebGLContextAttributes = {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "low-power",
  };
  try {
    const gl2 = canvas.getContext("webgl2", attrs) as WebGLRenderingContext | null;
    if (gl2) return gl2;
    return canvas.getContext("webgl", attrs) as WebGLRenderingContext | null;
  } catch {
    return null;
  }
}

/**
 * 纯原生 WebGL 流体极光渲染内核（零 Three.js 依赖）。
 * 同时支持主线程 HTMLCanvasElement 与 Web Worker OffscreenCanvas。
 */
export class AuroraWebGLRenderer {
  private readonly canvas: ShaderCanvasTarget;
  private readonly gl: WebGLRenderingContext;
  private readonly program: WebGLProgram;
  private readonly buffer: WebGLBuffer;
  private readonly uniforms: UniformHandles;
  private palette: AuroraPalette;
  private elapsedSec = STATIC_HERO_FRAME_SEC;
  private lastTickMs = 0;
  private lastDrawMs = 0;
  private quality: AuroraQualityParams = DEFAULT_QUALITY;
  private cssWidth = 1;
  private cssHeight = 1;
  private deviceDpr = 1;
  private rafId: number | null = null;
  private disposed = false;

  private constructor(
    canvas: ShaderCanvasTarget,
    gl: WebGLRenderingContext,
    program: WebGLProgram,
    buffer: WebGLBuffer,
    theme: AuroraThemeName,
  ) {
    this.canvas = canvas;
    this.gl = gl;
    this.program = program;
    this.buffer = buffer;
    this.palette = AURORA_PALETTES[theme];
    this.uniforms = {
      time: gl.getUniformLocation(program, "u_time"),
      resolution: gl.getUniformLocation(program, "u_resolution"),
      bg: gl.getUniformLocation(program, "u_bg"),
      c1: gl.getUniformLocation(program, "u_c1"),
      c2: gl.getUniformLocation(program, "u_c2"),
      c3: gl.getUniformLocation(program, "u_c3"),
      c4: gl.getUniformLocation(program, "u_c4"),
      c5: gl.getUniformLocation(program, "u_c5"),
      c6: gl.getUniformLocation(program, "u_c6"),
      lightMode: gl.getUniformLocation(program, "u_lightMode"),
      intensity: gl.getUniformLocation(program, "u_intensity"),
      detail: gl.getUniformLocation(program, "u_detail"),
    };
    this.uploadPalette();
    if (this.uniforms.detail) gl.uniform1f(this.uniforms.detail, this.quality.detail);
  }

  /** 安全工厂：无 WebGL 或编译失败时静默返回 null，上层回落 CSS 极光层 */
  static create(canvas: ShaderCanvasTarget, theme: string | undefined = "dark"): AuroraWebGLRenderer | null {
    const gl = acquireContext(canvas);
    if (!gl) return null;
    const program = createProgram(gl);
    if (!program) return null;
    const buffer = gl.createBuffer();
    if (!buffer) {
      gl.deleteProgram(program);
      return null;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    // 全屏覆盖三角形（3 顶点即可覆盖 [-1,1]²，较双三角形少一半光栅化边）
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    gl.useProgram(program);
    const posLoc = gl.getAttribLocation(program, "a_pos");
    if (posLoc >= 0) {
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    }

    return new AuroraWebGLRenderer(canvas, gl, program, buffer, resolveAuroraTheme(theme));
  }

  /**
   * Layer 2 质量参数：缩放渲染缓冲分辨率、片元细节与帧率上限；不重建上下文、不改变画面构图。
   */
  setQuality(quality: AuroraQualityParams): void {
    if (this.disposed) return;
    this.quality = {
      renderScale: Math.min(1, Math.max(0.25, quality.renderScale)),
      detail: Math.min(1, Math.max(0, quality.detail)),
      maxFps: Math.min(60, Math.max(15, quality.maxFps)),
    };
    this.gl.useProgram(this.program);
    if (this.uniforms.detail) this.gl.uniform1f(this.uniforms.detail, this.quality.detail);
    this.resize(this.cssWidth, this.cssHeight, this.deviceDpr);
  }

  resize(cssWidth: number, cssHeight: number, dpr = 1): void {
    if (this.disposed) return;
    this.cssWidth = cssWidth;
    this.cssHeight = cssHeight;
    this.deviceDpr = dpr;
    const safeDpr = Math.min(2, Math.max(1, dpr));
    const targetW = Math.max(64, Math.min(MAX_SHADER_DIM, Math.round(cssWidth * safeDpr * SHADER_RENDER_SCALE * this.quality.renderScale)));
    const targetH = Math.max(64, Math.min(MAX_SHADER_DIM, Math.round(cssHeight * safeDpr * SHADER_RENDER_SCALE * this.quality.renderScale)));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.gl.viewport(0, 0, targetW, targetH);
    this.gl.useProgram(this.program);
    if (this.uniforms.resolution) {
      this.gl.uniform2f(this.uniforms.resolution, targetW, targetH);
    }
  }

  setTheme(theme: string | undefined): void {
    if (this.disposed) return;
    this.palette = AURORA_PALETTES[resolveAuroraTheme(theme)];
    this.uploadPalette();
    // 无条件立即绘制一帧，确保 startViewTransition 截取新主题快照时 canvas 已就绪
    this.renderFrame(this.elapsedSec);
  }

  private uploadPalette(): void {
    const { gl, uniforms, palette } = this;
    gl.useProgram(this.program);
    if (uniforms.bg) gl.uniform3f(uniforms.bg, palette.bg[0], palette.bg[1], palette.bg[2]);
    if (uniforms.c1) gl.uniform3f(uniforms.c1, palette.c1[0], palette.c1[1], palette.c1[2]);
    if (uniforms.c2) gl.uniform3f(uniforms.c2, palette.c2[0], palette.c2[1], palette.c2[2]);
    if (uniforms.c3) gl.uniform3f(uniforms.c3, palette.c3[0], palette.c3[1], palette.c3[2]);
    if (uniforms.c4) gl.uniform3f(uniforms.c4, palette.c4[0], palette.c4[1], palette.c4[2]);
    if (uniforms.c5) gl.uniform3f(uniforms.c5, palette.c5[0], palette.c5[1], palette.c5[2]);
    if (uniforms.c6) gl.uniform3f(uniforms.c6, palette.c6[0], palette.c6[1], palette.c6[2]);
    if (uniforms.lightMode) gl.uniform1f(uniforms.lightMode, palette.lightMode);
    if (uniforms.intensity) gl.uniform1f(uniforms.intensity, palette.intensity);
  }

  renderFrame(timeSec = this.elapsedSec): void {
    if (this.disposed) return;
    this.elapsedSec = timeSec;
    const { gl, uniforms } = this;
    gl.useProgram(this.program);
    if (uniforms.time) gl.uniform1f(uniforms.time, timeSec);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  start(): void {
    if (this.disposed || this.rafId !== null) return;
    if (typeof requestAnimationFrame !== "function") {
      this.renderFrame(this.elapsedSec);
      return;
    }
    this.lastTickMs = performance.now();
    this.lastDrawMs = 0;
    const loop = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, (now - this.lastTickMs) / 1000));
      this.lastTickMs = now;
      this.elapsedSec += dt;
      if (now - this.lastDrawMs >= 1000 / this.quality.maxFps - 0.5) {
        this.lastDrawMs = now;
        this.renderFrame(this.elapsedSec);
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  pause(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  isRunning(): boolean {
    return this.rafId !== null;
  }

  dispose(): void {
    if (this.disposed) return;
    this.pause();
    this.disposed = true;
    this.gl.deleteBuffer(this.buffer);
    this.gl.deleteProgram(this.program);
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
