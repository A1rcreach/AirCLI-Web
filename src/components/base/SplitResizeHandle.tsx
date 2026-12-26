import { useRef, useState } from "react";
import { clsx } from "clsx";
import { playCue } from "../../runtime/soundscape";

export interface SplitResizeHandleProps {
  /** 当前面板像素宽度 */
  value: number;
  min: number;
  max: number;
  /** 向哪一侧拖拽会增大宽度：左侧主栏选 "right"，右侧停靠检查器选 "left" */
  direction: "left" | "right";
  /** 无障碍标签（如 "调整详情面板宽度"） */
  label: string;
  /** 键盘方向键步进（默认 16px，按住 Shift 为 3 倍） */
  step?: number;
  onChange: (next: number) => void;
  onReset: () => void;
  onDraggingChange?: (dragging: boolean) => void;
  className?: string;
}

/**
 * 可拖拽分隔手柄：
 * - 指针拖拽平滑调宽（带 Pointer Capture，不丢帧）；
 * - 双击或按 Enter / Space 恢复默认宽度；
 * - 键盘左右方向键微调（Shift 加速），Home / End 直达最小 / 最大值；
 * - 完整 ARIA separator 语义，适配 5 套主题与减弱动态效果。
 */
export function SplitResizeHandle({
  value,
  min,
  max,
  direction,
  label,
  step = 16,
  onChange,
  onReset,
  onDraggingChange,
  className,
}: SplitResizeHandleProps) {
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startValue: number; pointerId: number } | null>(null);
  const sign = direction === "right" ? 1 : -1;

  const stopDrag = (el: HTMLDivElement | null, pointerId?: number) => {
    if (!dragRef.current) return;
    if (el && pointerId !== undefined) {
      try {
        if (el.hasPointerCapture?.(pointerId)) el.releasePointerCapture(pointerId);
      } catch {
        /* 忽略 */
      }
    }
    dragRef.current = null;
    setDragging(false);
    onDraggingChange?.(false);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      tabIndex={0}
      data-split-handle=""
      data-dragging={dragging ? "true" : undefined}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          /* jsdom 或不支持 capture 时退化 */
        }
        dragRef.current = { startX: e.clientX, startValue: value, pointerId: e.pointerId };
        setDragging(true);
        onDraggingChange?.(true);
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d) return;
        const delta = (e.clientX - d.startX) * sign;
        onChange(d.startValue + delta);
      }}
      onPointerUp={(e) => stopDrag(e.currentTarget, e.pointerId)}
      onPointerCancel={(e) => stopDrag(e.currentTarget, e.pointerId)}
      onDoubleClick={() => {
        onReset();
        playCue("tap");
      }}
      onKeyDown={(e) => {
        const mult = e.shiftKey ? 3 : 1;
        if (e.key === "ArrowRight") {
          e.preventDefault();
          onChange(value + step * mult * sign);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          onChange(value - step * mult * sign);
        } else if (e.key === "Home") {
          e.preventDefault();
          onChange(min);
        } else if (e.key === "End") {
          e.preventDefault();
          onChange(max);
        } else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onReset();
          playCue("tap");
        }
      }}
      className={clsx(
        "group relative z-20 flex w-2 shrink-0 cursor-col-resize select-none touch-none items-center justify-center outline-none focus-visible:outline-none",
        className,
      )}
    >
      {/* 精细光学分割线 + 悬停/拖拽态握把胶囊 */}
      <span
        aria-hidden
        className={clsx(
          "pointer-events-none h-full w-px transition-colors duration-fast",
          dragging ? "bg-accent" : "bg-line-subtle/80 group-hover:bg-accent/70 group-focus-visible:bg-accent",
        )}
      />
      <span
        aria-hidden
        className={clsx(
          "pointer-events-none absolute h-8 w-1 rounded-full transition-[opacity,background-color,transform] duration-fast",
          dragging
            ? "scale-y-110 bg-accent opacity-100 shadow-[0_0_10px_var(--brand-star-glow)]"
            : "bg-fg-tertiary/50 opacity-0 group-hover:opacity-100 group-focus-visible:bg-accent group-focus-visible:opacity-100",
        )}
      />
    </div>
  );
}
