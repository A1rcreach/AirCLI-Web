import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "../base/Button";

const INLINE = "flex min-h-0 flex-1 flex-col";
const FULL =
  "fixed inset-0 z-(--z-overlay) flex min-h-0 flex-col animate-overlay-in bg-(--stage-bg) pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)]";

/**
 * 沉浸视图：同一棵子树在“嵌在页面里”与“铺满整个视口”之间切换，不重新挂载（日志流、终端会话不断）。
 * 子树始终渲染进同一个独立节点；铺满时把这个节点挪到 body 下（舞台带 backdrop-filter，留在里面的 fixed 只能铺满舞台），
 * 收起时挪回原位。铺满时盖住外壳（导航、顶栏、状态栏），尊重安全区；Esc 退出。手机上看日志、敲终端时用。
 */
export function ImmersiveFrame({
  on,
  onExit,
  label,
  children,
}: {
  on: boolean;
  onExit: () => void;
  label: string;
  children: ReactNode;
}) {
  const slot = useRef<HTMLDivElement>(null);
  // 搬运用的空壳节点：display: contents，不参与布局，只负责在原位与 body 之间挪动
  const [node] = useState(() => {
    const host = document.createElement("div");
    host.style.display = "contents";
    return host;
  });
  useLayoutEffect(() => {
    (on ? document.body : slot.current)?.appendChild(node);
  }, [on, node]);
  useLayoutEffect(() => () => node.remove(), [node]);
  // 铺满时把焦点收进来；Esc 在框内冒泡到这里处理（全局 keydown 只归 ShortcutProvider）
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (on && !frame.current?.contains(document.activeElement))
      frame.current?.focus();
  }, [on]);
  return (
    <>
      <div ref={slot} className={on ? "hidden" : INLINE} />
      {createPortal(
        <div
          ref={frame}
          tabIndex={on ? -1 : undefined}
          onKeyDown={
            on
              ? (e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    onExit();
                  }
                }
              : undefined
          }
          role={on ? "dialog" : undefined}
          aria-modal={on ? true : undefined}
          aria-label={on ? label : undefined}
          className={on ? FULL + " outline-none" : INLINE}
        >
          {children}
        </div>,
        node,
      )}
    </>
  );
}

/** 进入 / 退出沉浸视图的按钮（图标按钮，文字给读屏与悬停） */
export function ImmersiveToggle({
  on,
  onChange,
  enterLabel,
  exitLabel,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  enterLabel: string;
  exitLabel: string;
}) {
  return (
    <Button
      size="sm"
      variant="ghost"
      aria-label={on ? exitLabel : enterLabel}
      title={on ? exitLabel : enterLabel}
      aria-pressed={on}
      icon={
        on ? (
          <Minimize2 aria-hidden className="size-3.5" />
        ) : (
          <Maximize2 aria-hidden className="size-3.5" />
        )
      }
      onClick={() => onChange(!on)}
    />
  );
}
