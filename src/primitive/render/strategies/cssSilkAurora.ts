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

/**
 * 策略三：纯 CSS 渐变网格 + SVG 丝绸极光完整视觉等价策略。
 * 零 WebGL 上下文、零 Worker 分配、首帧即显，确保跨端（含无 WebGL / Tier 0 / 降级回退）呈现与 WebGL 丝绸极光一致的电影感层次。
 */
export class CssSilkAuroraStrategy implements AuroraRenderStrategy {
  readonly id = "css-silk" as const;
  readonly label = "CSS/SVG Silk Aurora";

  mount(options: AuroraRenderMountOptions): AuroraRendererSession {
    let disposed = false;
    let hidden = options.hidden;
    let reduced = options.reduced;

    const sync = () => {
      if (disposed) return;
      const state = computeState(hidden, reduced);
      options.host.dataset.cssSilk = "active";
      options.onStateChange(state);
    };

    sync();

    return {
      strategyId: this.id,
      resize() {
        // CSS/SVG 丝绸层基于视口自适应布局，无需重绘位图缓冲
      },
      setTheme() {
        // 全走语义 CSS 变量（--stage-aurora-ribbon-* / --brand-ribbon-*），切主题自动同步
      },
      setVisibility(nextHidden) {
        hidden = nextHidden;
        sync();
      },
      setQuality() {
        // CSS/SVG 丝绸层的材质开销由根节点 data-render-quality 驱动的 CSS 变量缩放
      },
      setReducedMotion(nextReduced) {
        reduced = nextReduced;
        sync();
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        delete options.host.dataset.cssSilk;
      },
    };
  }
}
