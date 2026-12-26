import { THEME_TRANSITION_EASING } from "./policy";
import { setStageTransitionFrozen } from "./stage-barrier";
import type {
  ThemeTransitionExecutionContext,
  ThemeTransitionGeometry,
  ThemeTransitionResult,
  ThemeTransitionStrategy,
  ViewTransitionLike,
} from "./types";

const TRANSITION_LAYER_ATTR = "data-theme-transition-layer";
const ROOT_CSS_VARS = [
  "--ac-theme-tx",
  "--ac-theme-ty",
  "--ac-theme-radius",
  "--ac-theme-angle",
  "--ac-theme-duration",
  "--ac-theme-from-bg",
] as const;

function applyGeometryVars(
  root: HTMLElement,
  geometry: ThemeTransitionGeometry,
  durationMs: number,
  fromBg?: string,
): void {
  root.style.setProperty("--ac-theme-tx", `${geometry.originX}px`);
  root.style.setProperty("--ac-theme-ty", `${geometry.originY}px`);
  root.style.setProperty("--ac-theme-radius", `${geometry.maxRadiusPx}px`);
  root.style.setProperty("--ac-theme-angle", `${geometry.angleDeg}deg`);
  root.style.setProperty("--ac-theme-duration", `${durationMs}ms`);
  if (fromBg) {
    root.style.setProperty("--ac-theme-from-bg", fromBg);
  }
}

function clearTransitionRootState(root: HTMLElement): void {
  delete root.dataset.themeTransition;
  for (const name of ROOT_CSS_VARS) {
    root.style.removeProperty(name);
  }
}

function removeTransitionLayers(doc: Pick<Document, "querySelectorAll">): void {
  const existing = doc.querySelectorAll(`[${TRANSITION_LAYER_ATTR}]`);
  for (const node of existing) {
    node.remove();
  }
}

/** 离屏读取当前已生效主题的画布底色令牌，确保 fallback 离场层与旧主题严丝合缝（零硬编码色值）。 */
function readCurrentPageBgToken(root: HTMLElement): string {
  try {
    const style = root.ownerDocument?.defaultView?.getComputedStyle?.(root);
    const value = style?.getPropertyValue("--color-bg-page").trim();
    if (value) return value;
  } catch {
    // 忽略只读/无计算样式环境
  }
  return "var(--color-bg-page)";
}

/**
 * 在元素上安全触发 WAAPI 动画并返回等待完成的 Promise；
 * 在缺少 Element.prototype.animate 的环境（如 jsdom）下平滑退化为可中断计时器。
 */
function runGpuAnimation(
  target: Element,
  keyframes: Keyframe[] | PropertyIndexedKeyframes,
  options: KeyframeAnimationOptions,
  signal: AbortSignal,
  durationMs: number,
): Promise<void> {
  if (signal.aborted) return Promise.resolve();

  if (typeof (target as Element & { animate?: Element["animate"] }).animate === "function") {
    try {
      const animation = target.animate(keyframes, options);
      return new Promise<void>((resolve) => {
        const finish = () => {
          signal.removeEventListener("abort", onAbort);
          resolve();
        };
        const onAbort = () => {
          try {
            animation.cancel();
          } catch {
            // 动画可能已结束
          }
          finish();
        };
        signal.addEventListener("abort", onAbort, { once: true });
        void animation.finished.then(finish, finish);
      });
    } catch {
      // 伪元素或环境不支持时走定时器回落
    }
  }

  return new Promise<void>((resolve) => {
    const timer = globalThis.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, Math.max(0, durationMs));
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      resolve();
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * 策略 1：瞬时原子令牌切换（Reduced-motion / Layer 3 极光硬下限挂起 / Tier 0 硬件上限）。
 * 仍完整执行目标主题资源就绪门控（如 glass 懒包），随后零开销原子提交。
 */
export class InstantTokenSwapStrategy implements ThemeTransitionStrategy {
  readonly channel = "instant" as const;

  async execute(context: ThemeTransitionExecutionContext): Promise<ThemeTransitionResult> {
    if (context.prepare) {
      await context.prepare(context.signal);
    }
    if (context.signal.aborted) {
      return {
        status: "aborted",
        channel: this.channel,
        fromTheme: context.fromTheme,
        toTheme: context.toTheme,
        transitionId: context.transitionId,
      };
    }

    const root = context.document.documentElement;
    removeTransitionLayers(context.document);
    clearTransitionRootState(root);
    await context.commit();

    return {
      status: "completed",
      channel: this.channel,
      fromTheme: context.fromTheme,
      toTheme: context.toTheme,
      transitionId: context.transitionId,
    };
  }
}

/**
 * 策略 2：原生 View Transitions API 径向光学揭幕（首选通道）。
 * 1. 先等待目标主题懒加载包就绪（零 FOUC）；
 * 2. 注入预计算几何令牌与旧主题底色，暂停后台 WebGL 连续重绘，再调用 document.startViewTransition 原子提交新主题；
 * 3. motion.css 以静态 clip-path: circle(0px ...) 锁住伪元素第 0 帧杜绝闪烁，vt.ready 时以显式像素 WAAPI 驱动径向揭幕，
 *    且不在 doc.body 内追加任何活体过渡层，避免 ::view-transition-new(root) 逐帧重光栅化；
 * 4. 任何中断或异常均自动 skipTransition、恢复舞台循环并彻底清理根属性。
 */
export class ViewTransitionAuroraStrategy implements ThemeTransitionStrategy {
  readonly channel = "view-transition" as const;
  private activeId: number | null = null;
  private activeTransition: ViewTransitionLike | null = null;
  private activeRoot: HTMLElement | null = null;
  private stageFrozen = false;

  private releaseStageFreeze(): void {
    if (!this.stageFrozen) return;
    this.stageFrozen = false;
    setStageTransitionFrozen(false);
  }

  abort(): void {
    this.activeId = null;
    const vt = this.activeTransition;
    this.activeTransition = null;
    if (vt) {
      try {
        vt.skipTransition();
      } catch {
        // 浏览器可能已跳过该过渡
      }
    }
    this.releaseStageFreeze();
    if (this.activeRoot) {
      clearTransitionRootState(this.activeRoot);
      this.activeRoot = null;
    }
  }

  async execute(context: ThemeTransitionExecutionContext): Promise<ThemeTransitionResult> {
    if (context.prepare) {
      await context.prepare(context.signal);
    }
    if (context.signal.aborted) {
      return {
        status: "aborted",
        channel: this.channel,
        fromTheme: context.fromTheme,
        toTheme: context.toTheme,
        transitionId: context.transitionId,
      };
    }

    const doc = context.document;
    const root = doc.documentElement;
    if (typeof doc.startViewTransition !== "function") {
      await context.commit();
      return {
        status: "completed",
        channel: this.channel,
        fromTheme: context.fromTheme,
        toTheme: context.toTheme,
        transitionId: context.transitionId,
      };
    }

    const fromBg = readCurrentPageBgToken(root);

    removeTransitionLayers(doc);
    // 几何令牌与旧主题底色必须在 startViewTransition 之前写入 :root：
    // 视图过渡伪元素一创建即落于 circle(0px ...)（零首帧闪烁），同时冻结活体子元素过渡与 SVG 置换滤镜。
    this.activeId = context.transitionId;
    applyGeometryVars(root, context.geometry, context.durationMs, fromBg);
    root.dataset.themeTransition = this.channel;
    this.activeRoot = root;

    let vt: ViewTransitionLike | null = null;
    const onAbort = () => {
      this.abort();
    };
    context.signal.addEventListener("abort", onAbort, { once: true });

    try {
      // 暂停后台 WebGL 连续 rAF 循环（commit 仍会无条件提交目标主题首帧），避免过渡期间逐帧触发 backdrop-filter 重算
      this.stageFrozen = true;
      setStageTransitionFrozen(true);

      vt = doc.startViewTransition(async () => {
        await context.commit();
      });
      this.activeTransition = vt;

      let readyOk = true;
      try {
        await vt.ready;
      } catch {
        readyOk = false;
      }

      if (readyOk && !context.signal.aborted) {
        const { originX, originY, maxRadiusPx } = context.geometry;
        const startClip = `circle(0px at ${originX}px ${originY}px)`;
        const endClip = `circle(${maxRadiusPx}px at ${originX}px ${originY}px)`;

        // 在 vt.ready 微任务中以显式像素 WAAPI 驱动 ::view-transition-new(root) 径向揭幕（避开 @keyframes 内 var() 导致的逐帧主线程重算），
        // 且不在 doc.body 内挂载活体光带层，保持新主题快照静止、全程纯 GPU 合成。
        const revealAnim = runGpuAnimation(
          root,
          { clipPath: [startClip, endClip] },
          {
            duration: context.durationMs,
            easing: THEME_TRANSITION_EASING,
            pseudoElement: "::view-transition-new(root)",
            fill: "both",
          },
          context.signal,
          context.durationMs,
        );

        await Promise.allSettled([revealAnim, vt.finished]);
      } else {
        await vt.finished.catch(() => undefined);
      }

      return {
        status: context.signal.aborted ? "aborted" : "completed",
        channel: this.channel,
        fromTheme: context.fromTheme,
        toTheme: context.toTheme,
        transitionId: context.transitionId,
      };
    } finally {
      context.signal.removeEventListener("abort", onAbort);
      // 仅当本次切换仍是当前活跃代次时才清理共享根状态与舞台冻结，
      // 防止快速连切时旧切换迟到的 finally 误伤新切换的 data-theme-transition 与冻结通道。
      if (this.activeId === context.transitionId) {
        this.activeId = null;
        if (this.activeTransition === vt) this.activeTransition = null;
        this.releaseStageFreeze();
        if (this.activeRoot === root) this.activeRoot = null;
        clearTransitionRootState(root);
      }
    }
  }
}

/**
 * 策略 3：极光丝绸 Fallback 通道（不支持 View Transitions API 的浏览器/环境）。
 * 1. 先等待目标主题资源就绪（零 FOUC）；
 * 2. 捕获旧主题底色令牌挂载离屏遮幕层 + 方向极光丝绸光带；
 * 3. 在遮幕完全覆盖首帧同步提交新主题，避免闪烁与布局跳动；
 * 4. 在统一缓动曲线上以纯 clip-path / transform / opacity 揭幕并彻底卸载 DOM 节点。
 */
export class SilkFallbackStrategy implements ThemeTransitionStrategy {
  readonly channel = "silk-fallback" as const;
  private activeId: number | null = null;
  private activeLayer: HTMLElement | null = null;
  private activeRoot: HTMLElement | null = null;

  abort(): void {
    this.activeId = null;
    if (this.activeLayer) {
      this.activeLayer.remove();
      this.activeLayer = null;
    }
    if (this.activeRoot) {
      clearTransitionRootState(this.activeRoot);
      this.activeRoot = null;
    }
  }

  async execute(context: ThemeTransitionExecutionContext): Promise<ThemeTransitionResult> {
    if (context.prepare) {
      await context.prepare(context.signal);
    }
    if (context.signal.aborted) {
      return {
        status: "aborted",
        channel: this.channel,
        fromTheme: context.fromTheme,
        toTheme: context.toTheme,
        transitionId: context.transitionId,
      };
    }

    const doc = context.document;
    const root = doc.documentElement;
    const fromBg = readCurrentPageBgToken(root);

    this.activeId = context.transitionId;
    removeTransitionLayers(doc);
    applyGeometryVars(root, context.geometry, context.durationMs, fromBg);
    root.dataset.themeTransition = this.channel;
    this.activeRoot = root;

    const layer = doc.createElement("div");
    layer.className = "ac-theme-silk-layer";
    layer.setAttribute(TRANSITION_LAYER_ATTR, this.channel);
    layer.setAttribute("aria-hidden", "true");

    const veil = doc.createElement("div");
    veil.className = "ac-theme-silk-veil";

    const ribbon = doc.createElement("div");
    ribbon.className = "ac-theme-silk-ribbon";

    layer.appendChild(veil);
    layer.appendChild(ribbon);
    doc.body?.appendChild(layer);
    this.activeLayer = layer;

    const onAbort = () => {
      this.abort();
    };
    context.signal.addEventListener("abort", onAbort, { once: true });

    try {
      // 遮幕已在帧 0 覆盖视口，此时原子提交新主题确保零闪烁
      await context.commit();

      const { originX, originY, maxRadiusPx } = context.geometry;
      const veilAnim = runGpuAnimation(
        veil,
        [
          { opacity: 0.94, clipPath: `circle(${maxRadiusPx}px at ${originX}px ${originY}px)` },
          { opacity: 0.56, offset: 0.55 },
          { opacity: 0, clipPath: `circle(0px at ${originX}px ${originY}px)` },
        ],
        {
          duration: context.durationMs,
          easing: THEME_TRANSITION_EASING,
          fill: "forwards",
        },
        context.signal,
        context.durationMs,
      );

      const ribbonAnim = runGpuAnimation(
        ribbon,
        [
          { opacity: 0, transform: "translate3d(-38%, -38%, 0) scale(0.92)" },
          { opacity: 0.9, offset: 0.35, transform: "translate3d(0%, 0%, 0) scale(1.02)" },
          { opacity: 0, transform: "translate3d(42%, 42%, 0) scale(1.08)" },
        ],
        {
          duration: context.durationMs,
          easing: THEME_TRANSITION_EASING,
          fill: "forwards",
        },
        context.signal,
        context.durationMs,
      );

      await Promise.allSettled([veilAnim, ribbonAnim]);

      return {
        status: context.signal.aborted ? "aborted" : "completed",
        channel: this.channel,
        fromTheme: context.fromTheme,
        toTheme: context.toTheme,
        transitionId: context.transitionId,
      };
    } finally {
      context.signal.removeEventListener("abort", onAbort);
      layer.remove();
      if (this.activeId === context.transitionId) {
        this.activeId = null;
        if (this.activeLayer === layer) this.activeLayer = null;
        if (this.activeRoot === root) this.activeRoot = null;
        clearTransitionRootState(root);
      }
    }
  }
}
