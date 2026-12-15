import type { ReactNode } from "react";
import { clsx } from "clsx";

export type Field = readonly [label: ReactNode, value: ReactNode, options?: { mono?: boolean; key?: string }];

/** 键值列表（详情面板、卡片里的属性）：值为空（null / undefined / ""）的行不显示。 */
export function Fields({ items, className }: { items: readonly Field[]; className?: string }) {
  const shown = items.filter(([, v]) => v !== null && v !== undefined && v !== "");
  return (
    <dl className={clsx("grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-4 gap-y-2 text-sm", className)}>
      {shown.map(([label, value, o], i) => (
        <div key={o?.key ?? i} className="contents">
          <dt className="text-fg-tertiary">{label}</dt>
          <dd className={clsx("min-w-0 break-words text-fg-secondary", o?.mono && "font-mono text-xs leading-5")}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
