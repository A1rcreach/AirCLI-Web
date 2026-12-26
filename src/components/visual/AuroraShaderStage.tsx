import { useEffect, useRef, useState } from "react";
import {
  defaultRenderRegistry,
  registerStageThemeCommitter,
  registerStageTransitionFreeze,
  resolveAuroraStageOwner,
  type AuroraRendererSession,
  type AuroraRenderStrategy,
  type RenderRegistry,
  type RenderRuntimeState,
  type RenderStrategyId,
} from "../../primitive/render";
import { isMotionReduced } from "../../primitive/reduced-motion";
import { FULL_RENDER_QUALITY, useHydrationSnapshot, useOptionalPerfController, useRenderQualitySnapshot } from "../../runtime/perf";

export interface AuroraShaderStageProps {
  /** 可选 DI 渲染策略注册表（默认使用启动期全局单例）。 */
  readonly registry?: RenderRegistry;
}

function readDocumentTheme(): string {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.dataset.theme ?? "dark";
}

function readMaterialTierZero(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.materialTier === "0";
}

/**
 * 极光流体背景舞台层：
 * 仅消费 RenderRegistry 启动期绑定的唯一渲染策略（OffscreenCanvas Worker WebGL / 主线程 WebGL / CSS+SVG 丝绸等价策略），
 * 不包含任何运行时环境探测或分支判断；在 Tier 0 或运行期致命异常时自动无缝回落至 CSS/SVG 丝绸策略。
 */
export function AuroraShaderStage({ registry = defaultRenderRegistry }: AuroraShaderStageProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const perfController = useOptionalPerfController();
  const hydration = useHydrationSnapshot();
  const interactiveAllowed = perfController ? hydration.auroraInteractiveReady : true;
  // Layer 2 质量参数：通过策略会话接口传入，变化时只调参不重挂载会话
  const qualitySnapshot = useRenderQualitySnapshot();
  const qualityProfile = perfController ? qualitySnapshot.profile : FULL_RENDER_QUALITY;
  const qualityRef = useRef(qualityProfile);
  const sessionRef = useRef<AuroraRendererSession | null>(null);
  const [strategyId, setStrategyId] = useState<RenderStrategyId>(() =>
    !interactiveAllowed || readMaterialTierZero() ? "css-silk" : registry.getBoundStrategy().id,
  );
  // 初始为 pending：WebGL 会话提交首帧前，舞台归属仍是 CSS 丝绸兜底层
  const [state, setState] = useState<RenderRuntimeState>("pending");

  useEffect(() => {
    const host = hostRef.current;
    const initialCanvas = canvasRef.current;
    if (!host || !initialCanvas) return;

    let disposed = false;
    let activeSession: AuroraRendererSession | null = null;
    let currentCanvas: HTMLCanvasElement = initialCanvas;
    let lastCommittedTheme = readDocumentTheme();
    let transitionFrozen = false;

    const getDims = () => {
      const rect = host.getBoundingClientRect();
      return {
        width: Math.max(1, Math.round(rect.width || window.innerWidth || 1280)),
        height: Math.max(1, Math.round(rect.height || window.innerHeight || 720)),
        dpr: window.devicePixelRatio || 1,
      };
    };

    const mountStrategy = (strategy: AuroraRenderStrategy, replaceCanvas = false) => {
      if (disposed) return;
      activeSession?.dispose();
      activeSession = null;

      if (replaceCanvas) {
        const fresh = document.createElement("canvas");
        fresh.className = "ac-shader-canvas";
        currentCanvas.replaceWith(fresh);
        currentCanvas = fresh;
      }

      const dims = getDims();
      setStrategyId(strategy.id);
      // 新会话提交首帧前回到 pending，避免沿用上一会话的已绘帧状态
      setState("pending");
      sessionRef.current = null;

      const currentTheme = readDocumentTheme();
      lastCommittedTheme = currentTheme;
      sessionRef.current = activeSession = strategy.mount({
        host,
        canvas: currentCanvas,
        theme: currentTheme,
        reduced: isMotionReduced(),
        hidden: document.hidden || transitionFrozen,
        width: dims.width,
        height: dims.height,
        dpr: dims.dpr,
        quality: qualityRef.current,
        onStateChange(nextState) {
          if (!disposed) {
            setState(nextState);
          }
        },
        onFatalFallback() {
          if (disposed) return;
          const next = registry.getNextFallbackStrategy(strategy.id);
          if (next) {
            mountStrategy(next, strategy.id === "worker-webgl");
          }
        },
      });
    };

    const desiredStrategy = (): AuroraRenderStrategy =>
      !interactiveAllowed || readMaterialTierZero() ? registry.getStrategy("css-silk") : registry.getBoundStrategy();

    mountStrategy(desiredStrategy());

    // Theme Commit Barrier：由 ThemeTransitionOrchestrator 在 commit 阶段直接同步驱动画布切换，消除 MutationObserver 异步滞后闪烁
    const unregisterThemeCommitter = registerStageThemeCommitter((nextTheme) => {
      if (disposed || !activeSession) return;
      lastCommittedTheme = nextTheme;
      return activeSession.setTheme(nextTheme);
    });

    const unregisterTransitionFreeze = registerStageTransitionFreeze((frozen) => {
      transitionFrozen = frozen;
      if (!disposed) {
        activeSession?.setVisibility(document.hidden || transitionFrozen);
      }
    });

    const onVisibility = () => {
      activeSession?.setVisibility(document.hidden || transitionFrozen);
    };
    document.addEventListener("visibilitychange", onVisibility);

    const observer = new MutationObserver(() => {
      const nextDesired = desiredStrategy();
      if (activeSession && activeSession.strategyId !== nextDesired.id) {
        mountStrategy(nextDesired, activeSession.strategyId === "worker-webgl");
        return;
      }
      const docTheme = readDocumentTheme();
      if (docTheme !== lastCommittedTheme) {
        lastCommittedTheme = docTheme;
        void activeSession?.setTheme(docTheme);
      }
      activeSession?.setReducedMotion(isMotionReduced());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-motion", "data-material-tier"],
    });

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            const dims = getDims();
            activeSession?.resize(dims.width, dims.height, dims.dpr);
          })
        : null;
    resizeObserver?.observe(host);

    return () => {
      disposed = true;
      unregisterThemeCommitter();
      unregisterTransitionFreeze();
      document.removeEventListener("visibilitychange", onVisibility);
      observer.disconnect();
      resizeObserver?.disconnect();
      activeSession?.dispose();
      activeSession = null;
      sessionRef.current = null;
    };
  }, [registry, interactiveAllowed]);

  useEffect(() => {
    qualityRef.current = qualityProfile;
    sessionRef.current?.setQuality(qualityProfile);
  }, [qualityProfile]);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      data-part="aurora-shader"
      data-render-strategy={strategyId}
      data-render-state={state}
      data-aurora-owner={resolveAuroraStageOwner(strategyId, state)}
      className="ac-shader-stage"
    >
      <canvas ref={canvasRef} className="ac-shader-canvas" />
    </div>
  );
}
