import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { clsx } from "clsx";

interface SplitViewProps {
  /** 左栏（列表）与右栏（详情）；各自内部决定哪里滚动（一般各是一个 ScrollRegion） */
  start: ReactNode;
  end: ReactNode;
  /** 左栏宽度（像素）与可调范围；拖动或方向键调宽，松手时 onResize 收到最终宽度 */
  width: number;
  min: number;
  max: number;
  step: number;
  onResize: (width: number) => void;
  /** 分隔条的无障碍名字（“调整列表宽度”） */
  label: string;
  /** 窄屏只显示一栏：给了就只渲染这一栏，没有分隔条 */
  only?: "start" | "end";
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/**
 * 列表 + 详情的分栏（app-shell.md：两栏各自滚动，中间 1px 分隔可拖动调宽）。
 * 外框固定、不滚动；拖动时宽度只在本地变，松手才回调（写配置只写一次）。分隔条是 role=separator，方向键按 step 调。
 */
export function SplitView({ start, end, width, min, max, step, onResize, label, only }: SplitViewProps) {
  const [drag, setDrag] = useState<number | null>(null);
  const origin = useRef<{ x: number; w: number } | null>(null);
  const shown = clamp(drag ?? width, min, max);
  if (only) return <div className="flex min-h-0 min-w-0 flex-1 flex-col">{only === "start" ? start : end}</div>;

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    origin.current = { x: e.clientX, w: shown };
    setDrag(shown);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!origin.current) return;
    setDrag(clamp(Math.round((origin.current.w + e.clientX - origin.current.x) / step) * step, min, max));
  };
  const up = () => {
    if (!origin.current) return;
    origin.current = null;
    if (drag !== null && drag !== width) onResize(drag);
    setDrag(null);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const delta = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
    if (!delta) return;
    e.preventDefault();
    const next = clamp(shown + delta, min, max);
    if (next !== width) onResize(next);
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1">
      <div className="flex min-h-0 shrink-0 flex-col" style={{ width: shown }}>
        {start}
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuenow={shown}
        aria-valuemin={min}
        aria-valuemax={max}
        tabIndex={0}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={key}
        className={clsx(
          "group relative z-10 -mx-1 w-2 shrink-0 cursor-col-resize touch-none outline-none",
          "before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-line-subtle before:transition-colors before:duration-fast",
          "hover:before:bg-accent focus-visible:before:bg-accent",
          drag !== null && "before:bg-accent",
        )}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">{end}</div>
    </div>
  );
}
