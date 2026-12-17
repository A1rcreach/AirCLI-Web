import type { ReactNode } from "react";
import { clsx } from "clsx";

export interface Column<R> {
  key: string;
  header: ReactNode;
  cell: (row: R) => ReactNode;
  /** 单元格的额外样式（宽度、等宽字体、对齐） */
  className?: string;
}

interface DataTableProps<R> {
  label: string;
  columns: readonly Column<R>[];
  rows: readonly R[];
  rowKey: (row: R) => string;
  /** 行可选：点击或回车触发；选中行高亮并带 aria-selected */
  onSelect?: (row: R) => void;
  selectedKey?: string | null;
  empty: ReactNode;
  /** 行的语气（例如被拒绝的审计行） */
  rowTone?: (row: R) => "danger" | "muted" | undefined;
}

/** 数据表：浮起的卡片面、表头吸顶带色、行悬停高亮、可点选行有左侧光条（键盘 Tab 到行后回车），空表给一句说明。列表页统一用它。 */
export function DataTable<R>({ label, columns, rows, rowKey, onSelect, selectedKey, empty, rowTone }: DataTableProps<R>) {
  return (
    <div className="overflow-x-auto rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) shadow-(--card-shadow)">
      <table aria-label={label} className="w-full border-collapse text-sm">
        <thead className="sticky top-0 z-10 bg-(--card-bg)">
          <tr className="border-b border-line-subtle bg-(--table-head-bg) text-left">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={clsx("whitespace-nowrap px-4 py-2 text-2xs font-semibold uppercase tracking-caps text-fg-tertiary", c.className)}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-12 text-center text-sm text-fg-tertiary">
                {empty}
              </td>
            </tr>
          ) : null}
          {rows.map((row) => {
            const key = rowKey(row);
            const selected = selectedKey === key;
            const tone = rowTone?.(row);
            return (
              <tr
                key={key}
                tabIndex={onSelect ? 0 : undefined}
                aria-selected={onSelect ? selected : undefined}
                onClick={onSelect ? () => onSelect(row) : undefined}
                onKeyDown={onSelect ? (e) => e.key === "Enter" && onSelect(row) : undefined}
                className={clsx(
                  "border-b border-line-subtle transition-colors duration-fast last:border-b-0 hover:bg-hover",
                  onSelect && "cursor-pointer outline-none focus-visible:bg-hover focus-visible:shadow-[inset_2px_0_0_var(--color-focus)]",
                  selected && "bg-selected shadow-[inset_2px_0_0_var(--color-accent)]",
                  tone === "danger" && "bg-state-danger-soft/40",
                  tone === "muted" && "text-fg-tertiary",
                )}
              >
                {columns.map((c) => (
                  <td key={c.key} className={clsx("px-4 py-[calc(var(--row-py)+2px)] align-middle", c.className)}>
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
