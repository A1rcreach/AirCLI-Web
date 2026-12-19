import { useEffect, useRef, useState } from "react";
import {
  AuroraWebGLRenderer,
  STATIC_HERO_FRAME_SEC,
  type AuroraWorkerInbound,
  type AuroraWorkerOutbound,
} from "../../primitive/shader";
import { isMotionReduced } from "../../primitive/reduced-motion";

export type ShaderRuntimeMode = "worker" | "main" | "fallback";
export type ShaderRuntimeState = "running" | "paused" | "static" | "fallback";

function readDocumentTheme(): string {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.dataset.theme ?? "dark";
}

function readMaterialTierZero(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.materialTier === "0";
}

function supportsOffscreenWorker(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof Worker !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.transferControlToOffscreen === "function"
  );
}

/**
 * 原生 WebGL + GLSL 实时流体极光着色器独立舞台层（零 Three.js）：
 * - 优先使用 OffscreenCanvas + Web Worker 将着色器循环彻底移出主线程；
 * - 不支持 OffscreenCanvas 时优雅回落至主线程原生 WebGL；
 * - 无 WebGL 环境或 Tier 0 低端降级时静默零报错回落至底层 CSS/SVG 丝绸极光；
 * - 强制监听 Page Visibility API（切后台立即停帧释放 GPU）与 data-motion="reduce"（定格静态构图帧）。
 */
export function AuroraShaderStage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<ShaderRuntimeMode>("fallback");
  const [state, setState] = useState<ShaderRuntimeState>("fallback");

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas || readMaterialTierZero()) {
      return;
    }

    let worker: Worker | null = null;
    let mainRenderer: AuroraWebGLRenderer | null = null;
    let disposed = false;

    const getDims = () => {
      const rect = host.getBoundingClientRect();
      return {
        width: Math.max(1, Math.round(rect.width || window.innerWidth || 1280)),
        height: Math.max(1, Math.round(rect.height || window.innerHeight || 720)),
        dpr: window.devicePixelRatio || 1,
      };
    };

    const computeState = (hidden: boolean, reduced: boolean): ShaderRuntimeState => {
      if (hidden) return "paused";
      if (reduced) return "static";
      return "running";
    };

    const postWorker = (msg: AuroraWorkerInbound) => {
      worker?.postMessage(msg);
    };

    const syncMainRenderer = (hidden: boolean, reduced: boolean) => {
      if (!mainRenderer) return;
      if (hidden) {
        mainRenderer.pause();
      } else if (reduced) {
        mainRenderer.pause();
        mainRenderer.renderFrame(STATIC_HERO_FRAME_SEC);
      } else {
        mainRenderer.start();
      }
      setState(computeState(hidden, reduced));
    };

    const startMainFallback = (replaceCanvas = false) => {
      if (disposed) return;
      let targetCanvas = canvas;
      if (replaceCanvas) {
        const fresh = document.createElement("canvas");
        fresh.className = "ac-shader-canvas";
        canvas.replaceWith(fresh);
        targetCanvas = fresh;
      }
      try {
        mainRenderer = AuroraWebGLRenderer.create(targetCanvas, readDocumentTheme());
      } catch {
        mainRenderer = null;
      }
      if (!mainRenderer) {
        setMode("fallback");
        setState("fallback");
        return;
      }
      const dims = getDims();
      mainRenderer.resize(dims.width, dims.height, dims.dpr);
      mainRenderer.renderFrame(STATIC_HERO_FRAME_SEC);
      setMode("main");
      syncMainRenderer(document.hidden, isMotionReduced());
    };

    const initialTheme = readDocumentTheme();
    const initialReduced = isMotionReduced();
    const initialHidden = document.hidden;

    if (supportsOffscreenWorker()) {
      try {
        const offscreen = canvas.transferControlToOffscreen();
        const w = new Worker(new URL("../../primitive/shader/aurora.worker.ts", import.meta.url), {
          type: "module",
        });
        worker = w;
        const dims = getDims();
        w.onmessage = (event: MessageEvent<AuroraWorkerOutbound>) => {
          if (disposed) return;
          if (event.data.type === "ready") {
            setMode("worker");
            setState(computeState(document.hidden, isMotionReduced()));
          } else if (event.data.type === "fallback") {
            w.terminate();
            worker = null;
            startMainFallback(true);
          }
        };
        w.onerror = () => {
          if (disposed) return;
          w.terminate();
          worker = null;
          startMainFallback(true);
        };
        const initMsg: AuroraWorkerInbound = {
          type: "init",
          canvas: offscreen,
          width: dims.width,
          height: dims.height,
          dpr: dims.dpr,
          theme: initialTheme,
          reduced: initialReduced,
          hidden: initialHidden,
        };
        w.postMessage(initMsg, [offscreen]);
      } catch {
        worker?.terminate();
        worker = null;
        startMainFallback();
      }
    } else {
      startMainFallback();
    }

    const onVisibility = () => {
      const hidden = document.hidden;
      const reduced = isMotionReduced();
      if (worker) {
        postWorker({ type: "visibility", hidden });
        setState(computeState(hidden, reduced));
      } else if (mainRenderer) {
        syncMainRenderer(hidden, reduced);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const observer = new MutationObserver(() => {
      const nextTheme = readDocumentTheme();
      const nextReduced = isMotionReduced();
      const hidden = document.hidden;
      if (worker) {
        postWorker({ type: "theme", theme: nextTheme });
        postWorker({ type: "motion", reduced: nextReduced });
        setState(computeState(hidden, nextReduced));
      } else if (mainRenderer) {
        mainRenderer.setTheme(nextTheme);
        syncMainRenderer(hidden, nextReduced);
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-motion"],
    });

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            const dims = getDims();
            if (worker) {
              postWorker({ type: "resize", width: dims.width, height: dims.height, dpr: dims.dpr });
            } else if (mainRenderer) {
              mainRenderer.resize(dims.width, dims.height, dims.dpr);
              if (!mainRenderer.isRunning()) mainRenderer.renderFrame();
            }
          })
        : null;
    resizeObserver?.observe(host);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      observer.disconnect();
      resizeObserver?.disconnect();
      if (worker) {
        postWorker({ type: "dispose" });
        worker.terminate();
        worker = null;
      }
      if (mainRenderer) {
        mainRenderer.dispose();
        mainRenderer = null;
      }
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-part="aurora-shader"
      data-shader-mode={mode}
      data-shader-state={state}
      className="ac-shader-stage"
    >
      <canvas ref={canvasRef} className="ac-shader-canvas" />
    </div>
  );
}
