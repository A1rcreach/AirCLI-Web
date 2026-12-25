import type { HTMLAttributes, ReactNode } from "react";
import { clsx } from "clsx";
import { bandCellEdges } from "./band";

/**
 * 信号带：一组同级指标收进同一块浮起的仪表面，格子之间用发丝线分段（窄屏 2 列、compact 以上 4 列），
 * 取代“一排雷同的独立方块”。BandSurface + bandCellEdges 给需要自定义格子内容的页面（总览）组合用；StatBand 是纯数字的现成形态。
 */
export function BandSurface({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      data-surface="panel"
      className={clsx(
        "stagger grid grid-cols-2 overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) bg-(image:--card-sheen) shadow-(--card-shadow) backdrop-blur-(--surface-blur) compact:grid-cols-4",
        className,
      )}
      {...rest}
    />
  );
}

export interface Stat {
  key: string;
  label: ReactNode;
  value: ReactNode;
  /** 数字颜色（语义色工具类，如 text-state-success）；同时决定标签前的状态灯 */
  tone?: string;
}

export function StatBand({
  label,
  stats,
  className,
  panelTone,
}: {
  label: string;
  stats: readonly Stat[];
  className?: string;
  panelTone?: "glass";
}) {
  return (
    <BandSurface aria-label={label} data-panel-tone={panelTone} className={className}>
      {stats.map((s, i) => (
        <div key={s.key} className={clsx("flex flex-col gap-1.5 px-4 py-3.5 narrow:px-5 narrow:py-4", bandCellEdges(i))}>
          <p className="flex items-center gap-2 text-xs text-fg-tertiary">
            <span aria-hidden className={clsx("size-1.5 rounded-full bg-current", s.tone ?? "text-fg-disabled")} />
            {s.label}
          </p>
          <p className={clsx("type-metric", s.tone ?? "text-fg")}>{s.value}</p>
        </div>
      ))}
    </BandSurface>
  );
}
