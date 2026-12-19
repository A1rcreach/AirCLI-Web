import type {
  RenderCapability,
  RenderMaterialTier,
  RenderProbeEnv,
  RenderStrategyId,
} from "./types";

const MOBILE_IOS_UA_RE = /\b(?:iPhone|iPad|iPod)\b/i;
const WEBGL_PROBE_ATTRS: WebGLContextAttributes = {
  alpha: false,
  antialias: false,
  depth: false,
  stencil: false,
  preserveDrawingBuffer: false,
  powerPreference: "low-power",
};

/** 识别 iOS / iPadOS WebKit（OffscreenCanvas + Worker WebGL 合成不稳定，跳过离屏 Worker）。 */
export function isMobileWebKit(env?: Pick<RenderProbeEnv, "userAgent" | "maxTouchPoints" | "platform">): boolean {
  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  const ua = env?.userAgent ?? nav?.userAgent ?? "";
  if (MOBILE_IOS_UA_RE.test(ua)) return true;
  const platform = env?.platform ?? nav?.platform ?? "";
  const touchPoints = env?.maxTouchPoints ?? nav?.maxTouchPoints ?? 0;
  return platform === "MacIntel" && touchPoints > 1;
}

function releaseWebGLContext(gl: WebGLRenderingContext | WebGL2RenderingContext | null): void {
  if (!gl) return;
  try {
    const lose = gl.getExtension("WEBGL_lose_context");
    lose?.loseContext();
  } catch {
    // 忽略扩展释放异常
  }
}

/** 探测主线程 WebGL2 / WebGL1 可用性并立即释放探测上下文，避免占用槽位。 */
export function probeMainThreadWebGL(env?: Pick<RenderProbeEnv, "mainThreadWebGL">): boolean {
  if (typeof env?.mainThreadWebGL === "boolean") return env.mainThreadWebGL;
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const gl =
      (canvas.getContext("webgl2", WEBGL_PROBE_ATTRS) as WebGL2RenderingContext | null) ??
      (canvas.getContext("webgl", WEBGL_PROBE_ATTRS) as WebGLRenderingContext | null);
    if (!gl) return false;
    releaseWebGLContext(gl);
    return true;
  } catch {
    return false;
  }
}

/** 探测 HTMLCanvasElement.prototype.transferControlToOffscreen 能力。 */
export function probeOffscreenTransfer(env?: Pick<RenderProbeEnv, "offscreenTransfer">): boolean {
  if (typeof env?.offscreenTransfer === "boolean") return env.offscreenTransfer;
  return (
    typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === "function"
  );
}

/** 探测 CSP 与 Worker 构造安全性（优雅捕获 SecurityError / 构造异常，绝不抛未捕获错误）。 */
export function probeCspAllowsWorker(env?: Pick<RenderProbeEnv, "cspAllowsWorker" | "probeWorkerCsp">): boolean {
  if (typeof env?.cspAllowsWorker === "boolean") return env.cspAllowsWorker;
  if (env?.probeWorkerCsp) {
    try {
      return Boolean(env.probeWorkerCsp());
    } catch {
      return false;
    }
  }
  if (typeof Worker === "undefined") return false;

  if (typeof document !== "undefined") {
    try {
      const meta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
      const content = meta?.getAttribute("content") ?? "";
      if (/worker-src\s+[^;]*'none'/i.test(content)) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * 在 offscreenTransfer && cspAllowsWorker 前提下探测 Worker 侧 OffscreenCanvas WebGL 可用性：
 * - iOS / iPadOS Mobile WebKit 直接返回 false，避免 OffscreenCanvas Worker 卡死在 opacity: 0；
 * - 实际探测 OffscreenCanvas WebGL 上下文，失败即返回 false。
 */
export function probeWorkerWebGL(
  prereq: { readonly mainThreadWebGL: boolean; readonly offscreenTransfer: boolean; readonly cspAllowsWorker: boolean },
  env?: RenderProbeEnv,
): boolean {
  if (!prereq.mainThreadWebGL || !prereq.offscreenTransfer || !prereq.cspAllowsWorker) {
    return false;
  }
  if (typeof env?.workerWebGL === "boolean") return env.workerWebGL;
  if (isMobileWebKit(env)) return false;

  if (env?.probeWorkerWebGL) {
    try {
      return Boolean(env.probeWorkerWebGL());
    } catch {
      return false;
    }
  }

  if (typeof OffscreenCanvas === "undefined") return false;
  try {
    const offscreen = new OffscreenCanvas(1, 1);
    const gl =
      (offscreen.getContext("webgl2", WEBGL_PROBE_ATTRS) as WebGL2RenderingContext | null) ??
      (offscreen.getContext("webgl", WEBGL_PROBE_ATTRS) as WebGLRenderingContext | null);
    if (!gl) return false;
    releaseWebGLContext(gl);
    return true;
  } catch {
    return false;
  }
}

/** 探测基础光学模糊（backdrop-filter）支持情况。 */
export function probeBackdropBlur(env?: Pick<RenderProbeEnv, "supportsBackdropBlur">): boolean {
  if (typeof env?.supportsBackdropBlur === "boolean") return env.supportsBackdropBlur;
  const css = globalThis.CSS;
  if (!css || typeof css.supports !== "function") return true;
  return (
    css.supports("backdrop-filter", "blur(1px)") ||
    css.supports("-webkit-backdrop-filter", "blur(1px)")
  );
}

/** 根据四维能力矩阵派生唯一推荐策略、材质档位上限与可读诊断原因，并冻结返回。 */
export function deriveRenderCapability(
  matrix: {
    readonly mainThreadWebGL: boolean;
    readonly offscreenTransfer: boolean;
    readonly cspAllowsWorker: boolean;
    readonly workerWebGL: boolean;
    readonly supportsBackdropBlur: boolean;
    readonly mobileWebKit?: boolean;
    readonly probedAt?: number;
  },
): RenderCapability {
  let recommendedStrategy: RenderStrategyId;
  let reason: string;

  if (matrix.workerWebGL && matrix.offscreenTransfer && matrix.cspAllowsWorker && matrix.mainThreadWebGL) {
    recommendedStrategy = "worker-webgl";
    reason = "worker-webgl-ready";
  } else if (matrix.mainThreadWebGL) {
    recommendedStrategy = "main-webgl";
    if (matrix.mobileWebKit) {
      reason = "main-webgl:mobile-webkit-offscreen-skipped";
    } else if (!matrix.cspAllowsWorker) {
      reason = "main-webgl:csp-worker-blocked";
    } else if (!matrix.offscreenTransfer) {
      reason = "main-webgl:no-offscreen-transfer";
    } else {
      reason = "main-webgl:worker-webgl-unavailable";
    }
  } else {
    recommendedStrategy = "css-silk";
    reason = "css-silk:no-webgl";
  }

  let maxMaterialTier: RenderMaterialTier;
  if (!matrix.supportsBackdropBlur) {
    maxMaterialTier = 0;
  } else if (recommendedStrategy === "css-silk") {
    maxMaterialTier = 1;
  } else {
    maxMaterialTier = 2;
  }

  return Object.freeze({
    mainThreadWebGL: matrix.mainThreadWebGL,
    offscreenTransfer: matrix.offscreenTransfer,
    cspAllowsWorker: matrix.cspAllowsWorker,
    workerWebGL: matrix.workerWebGL,
    supportsBackdropBlur: matrix.supportsBackdropBlur,
    recommendedStrategy,
    maxMaterialTier,
    reason,
    probedAt: matrix.probedAt ?? Date.now(),
  });
}

/**
 * 渲染能力一次性启动探测器：
 * 首次调用执行完整四维探测矩阵并缓存不可变结果，后续读取零探测开销。
 */
export class RenderCapabilityProbe {
  private cached: RenderCapability | null = null;

  probe(env?: RenderProbeEnv): RenderCapability {
    if (this.cached && !env) {
      return this.cached;
    }

    const mobileWebKit = isMobileWebKit(env);
    const mainThreadWebGL = probeMainThreadWebGL(env);
    const offscreenTransfer = probeOffscreenTransfer(env);
    const cspAllowsWorker = probeCspAllowsWorker(env);
    const workerWebGL = probeWorkerWebGL({ mainThreadWebGL, offscreenTransfer, cspAllowsWorker }, env);
    const supportsBackdropBlur = probeBackdropBlur(env);
    const probedAt = env?.now ? env.now() : Date.now();

    const capability = deriveRenderCapability({
      mainThreadWebGL,
      offscreenTransfer,
      cspAllowsWorker,
      workerWebGL,
      supportsBackdropBlur,
      mobileWebKit,
      probedAt,
    });

    if (!env) {
      this.cached = capability;
    }
    return capability;
  }

  getCached(): RenderCapability {
    return this.cached ?? this.probe();
  }

  /** 仅用于单测重置或注入不可变能力快照。 */
  reset(override?: RenderCapability | null): void {
    this.cached = override ? Object.freeze({ ...override }) : null;
  }
}

export const defaultRenderCapabilityProbe = new RenderCapabilityProbe();

/** 获取应用启动期缓存的不可变渲染能力对象。 */
export function getRenderCapability(): RenderCapability {
  return defaultRenderCapabilityProbe.getCached();
}

/** 重置或注入全局默认能力探测缓存（单测专用）。 */
export function resetRenderCapabilityCache(override?: RenderCapability | null): void {
  defaultRenderCapabilityProbe.reset(override);
}
