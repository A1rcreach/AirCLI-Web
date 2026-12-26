import { isMotionReduced } from "./reduced-motion";

/**
 * 光影交互编排（待办第 7 条）：
 * 核心交互表面（按钮、操作按钮、可点击卡片 / 聚光卡）以 data-light 标注，内部放一层 aria-hidden 的 [data-light-layer]。
 * - 指针悬停：把指针相对坐标写入 --pointer-x / --pointer-y，CSS 让一团主题语义色柔光跟随指针；
 * - 点击 / 键盘触发：从触点生成一枚 .light-ripple，高光水波纹向外扩散并柔和回落，动画结束后自行移除；
 * 只改 CSS 变量、transform 与 opacity，零布局重排；波纹层 overflow 裁剪且位于文字下方，不遮挡文字与边框。
 * 减弱动态效果时不生成波纹（柔光跟随保留为静态反馈）。
 */

export const LIGHT_RIPPLE_CLASS = "light-ripple";
const RIPPLE_FALLBACK_MS = 900;

function surfaceOf(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest("[data-light]");
  return el instanceof HTMLElement ? el : null;
}

function blocked(el: HTMLElement): boolean {
  return el.matches(":disabled") || el.getAttribute("aria-disabled") === "true" || el.closest("[data-light='off']") !== null;
}

function localPoint(el: HTMLElement, clientX: number, clientY: number): [number, number] {
  const rect = el.getBoundingClientRect();
  return [clientX - rect.left, clientY - rect.top];
}

function setPointer(el: HTMLElement, x: number, y: number) {
  el.style.setProperty("--pointer-x", x.toFixed(1) + "px");
  el.style.setProperty("--pointer-y", y.toFixed(1) + "px");
}

/** 在表面的光影层上从 (x, y) 扩散一枚波纹；返回生成的节点（减弱动态或无光影层时返回 null） */
export function spawnRipple(el: HTMLElement, x: number, y: number): HTMLElement | null {
  if (isMotionReduced()) return null;
  const layer = el.querySelector<HTMLElement>(":scope > [data-light-layer]");
  if (!layer) return null;
  const ripple = document.createElement("span");
  ripple.className = LIGHT_RIPPLE_CLASS;
  ripple.style.setProperty("--ripple-x", x.toFixed(1) + "px");
  ripple.style.setProperty("--ripple-y", y.toFixed(1) + "px");
  let timerId: number | null = null;
  const drop = () => {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    ripple.remove();
  };
  ripple.addEventListener("animationend", drop, { once: true });
  // 动画被中途打断（节点隐藏等）时兜底清理
  timerId = window.setTimeout(drop, RIPPLE_FALLBACK_MS);
  layer.appendChild(ripple);
  return ripple;
}

/** 安装全局光影交互监听；返回卸载函数。 */
export function installLightOrchestration(): () => void {
  if (typeof document === "undefined") return () => undefined;

  let moveFrame = 0;
  let pendingMove: { el: HTMLElement; clientX: number; clientY: number } | null = null;
  let lastApplied: { el: HTMLElement; x: string; y: string } | null = null;

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    const el = surfaceOf(event.target);
    if (!el || blocked(el)) return;
    pendingMove = { el, clientX: event.clientX, clientY: event.clientY };
    if (!moveFrame) {
      moveFrame = requestAnimationFrame(() => {
        moveFrame = 0;
        const move = pendingMove;
        pendingMove = null;
        if (!move || !move.el.isConnected) return;
        const [x, y] = localPoint(move.el, move.clientX, move.clientY);
        const sx = x.toFixed(1) + "px";
        const sy = y.toFixed(1) + "px";
        if (lastApplied && lastApplied.el === move.el && lastApplied.x === sx && lastApplied.y === sy) return;
        move.el.style.setProperty("--pointer-x", sx);
        move.el.style.setProperty("--pointer-y", sy);
        lastApplied = { el: move.el, x: sx, y: sy };
      });
    }
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const el = surfaceOf(event.target);
    if (!el || blocked(el)) return;
    const [x, y] = localPoint(el, event.clientX, event.clientY);
    setPointer(el, x, y);
    lastApplied = { el, x: x.toFixed(1) + "px", y: y.toFixed(1) + "px" };
    spawnRipple(el, x, y);
  };

  // 键盘触发（Enter / 空格）产生的 click detail 为 0：从表面中心扩散
  const onClick = (event: MouseEvent) => {
    if (event.detail !== 0) return;
    const el = surfaceOf(event.target);
    if (!el || blocked(el)) return;
    spawnRipple(el, el.clientWidth / 2, el.clientHeight / 2);
  };

  document.addEventListener("pointermove", onPointerMove, { passive: true });
  document.addEventListener("pointerdown", onPointerDown, { passive: true });
  document.addEventListener("click", onClick, true);

  return () => {
    document.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("click", onClick, true);
    if (moveFrame) cancelAnimationFrame(moveFrame);
  };
}
