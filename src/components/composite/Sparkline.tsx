import { useId } from "react";

interface SparklineProps {
  /** 按时间顺序的值；null 是缺口（那一刻没有数据） */
  values: readonly (number | null)[];
  /** 纵轴上限；不给时取数据最大值（至少 1，全零时线贴底） */
  max?: number;
  /** 线与填充的颜色（CSS 颜色或变量） */
  color?: string;
  /** 一屏最多放的点数（时间窗口）；点少时按 minPoints 铺开，新数据总在右边 */
  capacity: number;
  minPoints?: number;
  className?: string;
  label: string;
}

/** 迷你趋势线：面积渐变 + 线 + 末端发光点。纯 SVG，随容器拉伸；只表达趋势，具体数值由旁边的大数字给。 */
export function Sparkline({ values, max, color = "var(--color-accent-solid)", capacity: cap, minPoints = 12, className, label }: SparklineProps) {
  const capacity = Math.min(cap, Math.max(values.length, minPoints));
  const id = useId();
  const W = 100;
  const H = 32;
  const top = Math.max(max ?? 0, ...values.map((v) => v ?? 0), 1e-9);
  const step = W / Math.max(1, capacity - 1);
  const offset = (capacity - values.length) * step;
  const pts = values.map((v, i) => (v === null ? null : ([offset + i * step, H - 2 - (v / top) * (H - 4)] as const)));
  const runs: (readonly (readonly [number, number])[])[] = [];
  let cur: (readonly [number, number])[] = [];
  for (const p of pts) {
    if (p) cur.push(p);
    else if (cur.length) {
      runs.push(cur);
      cur = [];
    }
  }
  if (cur.length) runs.push(cur);
  const line = (run: readonly (readonly [number, number])[]) => run.map(([x, y], i) => (i ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2)).join(" ");
  const last = [...pts].reverse().find((p) => p !== null);
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1="0" y1={H - 1} x2={W} y2={H - 1} stroke="var(--color-border-subtle)" strokeWidth="1" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
      {runs.map((run, i) => (
        <g key={i}>
          <path d={line(run) + ` L ${(run.at(-1)?.[0] ?? 0).toFixed(2)} ${H} L ${(run[0]?.[0] ?? 0).toFixed(2)} ${H} Z`} fill={`url(#${id})`} />
          <path d={line(run)} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        </g>
      ))}
      {last ? <circle cx={last[0]} cy={last[1]} r="1.6" fill={color} style={{ filter: `drop-shadow(0 0 3px ${color})` }} vectorEffect="non-scaling-stroke" /> : null}
    </svg>
  );
}
