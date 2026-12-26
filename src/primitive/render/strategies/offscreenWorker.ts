import type { AuroraWorkerInbound, AuroraWorkerOutbound } from "../../shader";
import type {
  AuroraRenderMountOptions,
  AuroraRenderStrategy,
  AuroraRendererSession,
  RenderRuntimeState,
} from "../types";

const DEFAULT_READY_TIMEOUT_MS = 1500;

export interface OffscreenWorkerStrategyOptions {
  readonly readyTimeoutMs?: number;
  readonly createWorker?: () => Worker;
}

function computeState(hidden: boolean, reduced: boolean): RenderRuntimeState {
  if (hidden) return "paused";
  if (reduced) return "static";
  return "running";
}

function defaultCreateWorker(): Worker {
  return new Worker(new URL("../../shader/aurora.worker.ts", import.meta.url), {
    type: "module",
  });
}

/**
 * 策略一：OffscreenCanvas + Module Web Worker 离屏 WebGL 渲染策略。
 * 含启动就绪超时守卫与 SecurityError / onerror / fallback 清理回退，绝不让画布卡死在 opacity: 0。
 */
export class OffscreenCanvasWorkerStrategy implements AuroraRenderStrategy {
  readonly id = "worker-webgl" as const;
  readonly label = "OffscreenCanvas Worker WebGL";
  private readonly readyTimeoutMs: number;
  private readonly createWorker: () => Worker;

  constructor(options: OffscreenWorkerStrategyOptions = {}) {
    this.readyTimeoutMs = options.readyTimeoutMs ?? DEFAULT_READY_TIMEOUT_MS;
    this.createWorker = options.createWorker ?? defaultCreateWorker;
  }

  mount(options: AuroraRenderMountOptions): AuroraRendererSession {
    let worker: Worker | null = null;
    let ready = false;
    let disposed = false;
    let hidden = options.hidden;
    let reduced = options.reduced;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let nextAckId = 0;
    const pendingThemeAcks = new Map<number, () => void>();

    const flushPendingAcks = () => {
      for (const resolve of pendingThemeAcks.values()) {
        resolve();
      }
      pendingThemeAcks.clear();
    };

    const clearReadyTimer = () => {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const failToFallback = () => {
      if (disposed) return;
      disposed = true;
      clearReadyTimer();
      flushPendingAcks();
      if (worker) {
        try {
          worker.terminate();
        } catch {
          // 忽略终止异常
        }
        worker = null;
      }
      options.onStateChange("fallback");
      options.onFatalFallback?.();
    };

    const post = (msg: AuroraWorkerInbound) => {
      if (disposed || !worker) return;
      try {
        worker.postMessage(msg);
      } catch {
        failToFallback();
      }
    };

    try {
      const offscreen = options.canvas.transferControlToOffscreen();
      const w = this.createWorker();
      worker = w;

      w.onmessage = (event: MessageEvent<AuroraWorkerOutbound>) => {
        if (disposed) return;
        if (event.data.type === "ready") {
          ready = true;
          clearReadyTimer();
          options.onStateChange(computeState(hidden, reduced));
        } else if (event.data.type === "fallback") {
          failToFallback();
        } else if (event.data.type === "theme-ack") {
          const resolve = pendingThemeAcks.get(event.data.ackId);
          if (resolve) {
            pendingThemeAcks.delete(event.data.ackId);
            resolve();
          }
        }
      };

      w.onerror = () => {
        failToFallback();
      };

      timeoutId = setTimeout(() => {
        if (!ready && !disposed) {
          failToFallback();
        }
      }, this.readyTimeoutMs);

      const initMsg: AuroraWorkerInbound = {
        type: "init",
        canvas: offscreen,
        width: options.width,
        height: options.height,
        dpr: options.dpr,
        theme: options.theme,
        reduced: options.reduced,
        hidden: options.hidden,
        quality: options.quality,
      };
      w.postMessage(initMsg, [offscreen]);
    } catch {
      failToFallback();
    }

    return {
      strategyId: this.id,
      resize(width, height, dpr) {
        post({ type: "resize", width, height, dpr });
      },
      setTheme(theme) {
        if (disposed || !worker) return;
        const ackId = ++nextAckId;
        return new Promise<void>((resolve) => {
          pendingThemeAcks.set(ackId, resolve);
          post({ type: "theme", theme, ackId });
          if (disposed || !worker) {
            pendingThemeAcks.delete(ackId);
            resolve();
          }
        });
      },
      setVisibility(nextHidden) {
        hidden = nextHidden;
        post({ type: "visibility", hidden: nextHidden });
        if (ready && !disposed) {
          options.onStateChange(computeState(hidden, reduced));
        }
      },
      setQuality(quality) {
        post({ type: "quality", quality });
      },
      setReducedMotion(nextReduced) {
        reduced = nextReduced;
        post({ type: "motion", reduced: nextReduced });
        if (ready && !disposed) {
          options.onStateChange(computeState(hidden, reduced));
        }
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        clearReadyTimer();
        flushPendingAcks();
        if (worker) {
          try {
            worker.postMessage({ type: "dispose" } satisfies AuroraWorkerInbound);
            worker.terminate();
          } catch {
            // 忽略清理异常
          }
          worker = null;
        }
      },
    };
  }
}
