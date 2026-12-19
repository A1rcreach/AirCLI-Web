import { AuroraWebGLRenderer, STATIC_HERO_FRAME_SEC } from "../../shader";
import type {
  AuroraRenderMountOptions,
  AuroraRenderStrategy,
  AuroraRendererSession,
  RenderRuntimeState,
} from "../types";

function computeState(hidden: boolean, reduced: boolean): RenderRuntimeState {
  if (hidden) return "paused";
  if (reduced) return "static";
  return "running";
}

export interface MainThreadWebGLStrategyOptions {
  readonly createRenderer?: (canvas: HTMLCanvasElement, theme: string) => AuroraWebGLRenderer | null;
}

/**
 * 策略二：主线程原生 WebGL 丝绸极光策略。
 * 适用于支持 WebGL 但不支持 OffscreenCanvas Worker（如 iOS Safari / 严格 CSP）的运行环境。
 */
export class MainThreadWebGLStrategy implements AuroraRenderStrategy {
  readonly id = "main-webgl" as const;
  readonly label = "Main-Thread WebGL";
  private readonly createRenderer: (canvas: HTMLCanvasElement, theme: string) => AuroraWebGLRenderer | null;

  constructor(options: MainThreadWebGLStrategyOptions = {}) {
    this.createRenderer = options.createRenderer ?? ((canvas, theme) => AuroraWebGLRenderer.create(canvas, theme));
  }

  mount(options: AuroraRenderMountOptions): AuroraRendererSession {
    let disposed = false;
    let hidden = options.hidden;
    let reduced = options.reduced;
    let renderer: AuroraWebGLRenderer | null = null;

    const syncLoop = () => {
      if (!renderer || disposed) return;
      if (hidden) {
        renderer.pause();
      } else if (reduced) {
        renderer.pause();
        renderer.renderFrame(STATIC_HERO_FRAME_SEC);
      } else {
        renderer.start();
      }
      options.onStateChange(computeState(hidden, reduced));
    };

    try {
      renderer = this.createRenderer(options.canvas, options.theme);
    } catch {
      renderer = null;
    }

    if (!renderer) {
      options.onStateChange("fallback");
      options.onFatalFallback?.();
    } else {
      renderer.setQuality(options.quality);
      renderer.resize(options.width, options.height, options.dpr);
      renderer.renderFrame(STATIC_HERO_FRAME_SEC);
      syncLoop();
    }

    return {
      strategyId: this.id,
      resize(width, height, dpr) {
        if (!renderer || disposed) return;
        renderer.resize(width, height, dpr);
        if (!renderer.isRunning()) {
          renderer.renderFrame();
        }
      },
      setTheme(theme) {
        if (!renderer || disposed) return;
        renderer.setTheme(theme);
      },
      setVisibility(nextHidden) {
        hidden = nextHidden;
        syncLoop();
      },
      setQuality(quality) {
        if (!renderer || disposed) return;
        renderer.setQuality(quality);
        if (!renderer.isRunning()) {
          renderer.renderFrame();
        }
      },
      setReducedMotion(nextReduced) {
        reduced = nextReduced;
        syncLoop();
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        if (renderer) {
          renderer.dispose();
          renderer = null;
        }
      },
    };
  }
}
