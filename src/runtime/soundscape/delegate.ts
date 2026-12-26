import { playCue, type SoundCue } from "./engine";
import { readSoundscapeEnabled, subscribeSoundscape } from "./preference";

/**
 * 全局交互声景：一个委托监听器覆盖核心交互，组件只需按需标注 data-sound。
 * - data-sound="<cue>"：显式指定提示音；data-sound="off"：该元素及其内部不出声；
 * - 未标注时按语义推断：开关 / 按下态按钮 → toggle；侧栏与标签链接 → switch；主按钮 → tap；其余按钮 → tap（很轻）。
 * - Inspector 与对话框的开合通过观察 DOM 状态变化发 open / close。
 */

const INTERACTIVE = "button, a[href], [role='button'], [role='switch'], [role='menuitemradio'], [role='menuitem'], [role='radio'], [role='tab'], [role='checkbox'], summary";

function isCue(v: string | null): v is SoundCue {
  return v === "tap" || v === "toggle" || v === "switch" || v === "success" || v === "warning" || v === "open" || v === "close";
}

export function cueForTarget(target: EventTarget | null): SoundCue | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest(INTERACTIVE);
  if (!el) return null;
  if (el.matches(":disabled") || el.getAttribute("aria-disabled") === "true") return null;
  const marked = (el.closest("[data-sound]") as HTMLElement | null)?.dataset.sound ?? null;
  if (marked === "off") return null;
  if (isCue(marked)) return marked;
  const role = el.getAttribute("role");
  if (role === "switch" || role === "checkbox" || el.hasAttribute("aria-pressed") || el.hasAttribute("aria-checked")) return "toggle";
  if (el.tagName === "A") {
    if (el.closest("[data-surface='chrome'], nav")) return "switch";
    return null;
  }
  if (role === "tab") return "switch";
  if (el.getAttribute("aria-haspopup") === "dialog" || el.getAttribute("aria-haspopup") === "menu") return "open";
  return "tap";
}

/** 安装全局声景监听（默认静音态零监听器与零 MutationObserver，开启时即时挂载、关闭时对称卸载）；返回卸载函数。 */
export function installSoundscape(): () => void {
  if (typeof document === "undefined") return () => undefined;
  const play = (cue: SoundCue) => {
    if (readSoundscapeEnabled()) playCue(cue);
  };

  const onClick = (event: MouseEvent) => {
    try {
      const cue = cueForTarget(event.target);
      if (cue) play(cue);
    } catch {
      /* 静默 */
    }
  };

  let attached = false;
  let observer: MutationObserver | null = null;

  const attach = () => {
    if (attached) return;
    attached = true;
    document.addEventListener("click", onClick, true);
    if (typeof MutationObserver !== "undefined") {
      observer = new MutationObserver((records) => {
        try {
          for (const r of records) {
            const el = r.target as Element;
            if (r.attributeName === "data-inspector" && r.oldValue !== null) {
              const next = el.getAttribute("data-inspector");
              if (r.oldValue === "closed" && next !== "closed") play("open");
              else if (r.oldValue !== "closed" && next === "closed") play("close");
            } else if (r.attributeName === "data-state" && r.oldValue !== null && el.getAttribute("role") === "dialog") {
              const next = el.getAttribute("data-state");
              if (r.oldValue !== "open" && next === "open") play("open");
              else if (r.oldValue === "open" && next !== "open") play("close");
            }
          }
        } catch {
          /* 静默 */
        }
      });
      observer.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["data-inspector", "data-state"], attributeOldValue: true });
    }
  };

  const detach = () => {
    if (!attached) return;
    attached = false;
    document.removeEventListener("click", onClick, true);
    observer?.disconnect();
    observer = null;
  };

  const sync = () => {
    if (readSoundscapeEnabled()) attach();
    else detach();
  };

  sync();
  const unsubscribe = subscribeSoundscape(sync);

  return () => {
    unsubscribe();
    detach();
  };
}
