import type { ReactNode } from "react";
import { clsx } from "clsx";

/** 一个大数字加说明：卡片和统计条里用。 */
export function Metric({ value, tone, label }: { value: ReactNode; tone?: string; label: ReactNode }) {
  return (
    <div className="flex flex-col">
      <span className={clsx("type-metric", tone ?? "text-fg")}>{value}</span>
      <span className="text-xs text-fg-tertiary">{label}</span>
    </div>
  );
}
