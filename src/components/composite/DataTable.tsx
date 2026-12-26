import type { KeyboardEvent, ReactNode } from "react";
import { clsx } from "clsx";
import { BREAKPOINTS } from "../../primitive/viewport";
import { useViewportWidth } from "../../runtime/viewport";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  /**
   * 窄屏卡片布局时的角色：
   * - primary：主行（名字 / 标题）
   * - secondary：辅行（状态、时间等）
   * - meta：右上角或次要徽章
   * - omit：窄屏不展示（桌面表仍显示）
   * 未标注时：第一列当 primary，其余当 secondary。
   */
  priority?: "primary" | "secondary" | "meta" | "omit";
};

interface DataTableProps<T> {
  label: string;
  columns: Column<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  selectedKey?: string | null;
  focusedKey?: string | null;
  onSelect?: (row: T) => void;
  rowTone?: (row: T) => "danger" | "muted" | undefined;
  empty?: ReactNode;
  className?: string;
}

/**
 * 数据表：宽屏是带表头带的卡片表；窄屏改成适合手指的卡片列表（主行 + 辅行 + 可选 meta），
 * 避免次要列硬挤或随意折行。列可通过 priority 控制窄屏呈现。
 */
export function DataTable<T>({ label, columns, rows, rowKey, selectedKey, focusedKey, onSelect, rowTone, empty, className }: DataTableProps<T>) {
  const narrow = useViewportWidth() < BREAKPOINTS.narrow;
  if (narrow) {
    return (
      <MobileCards
        label={label}
        columns={columns}
        rows={rows}
        rowKey={rowKey}
        selectedKey={selectedKey}
        focusedKey={focusedKey}
        onSelect={onSelect}
        rowTone={rowTone}
        empty={empty}
        className={className}
      />
    );
  }
  return (
    <div className={clsx("overflow-hidden rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) shadow-(--card-shadow)", className)}>
      <table className="w-full min-w-0 border-collapse text-sm" aria-label={label}>
        <thead>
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
            const focused = focusedKey === key && !selected;
            const tone = rowTone?.(row);
            return (
              <tr
                key={key}
                data-queue-row={key}
                data-queue-focused={focused ? "true" : undefined}
                tabIndex={onSelect ? 0 : undefined}
                aria-selected={onSelect ? selected : undefined}
                onClick={onSelect ? () => onSelect(row) : undefined}
                onKeyDown={onSelect ? (e: KeyboardEvent) => e.key === "Enter" && onSelect(row) : undefined}
                className={clsx(
                  "border-b border-line-subtle transition-colors duration-fast last:border-b-0 hover:bg-hover",
                  onSelect && "cursor-pointer outline-none focus-visible:bg-hover focus-visible:shadow-[inset_2px_0_0_var(--color-focus)]",
                  focused && "bg-hover/75 shadow-[inset_2px_0_0_var(--color-focus)]",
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

function MobileCards<T>({ label, columns, rows, rowKey, selectedKey, focusedKey, onSelect, rowTone, empty, className }: DataTableProps<T>) {
  const primary = columns.find((c) => c.priority === "primary") ?? columns[0];
  const meta = columns.filter((c) => c.priority === "meta");
  const secondary = columns
    .filter((c) => {
      if (c === primary) return false;
      if (c.priority === "omit" || c.priority === "meta") return false;
      if (c.priority === "secondary") return true;
      return columns.indexOf(c) > 0;
    })
    .slice(0, 3);

  if (rows.length === 0) {
    return (
      <div role="list" aria-label={label} className={clsx("rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) px-4 py-12 text-center text-sm text-fg-tertiary shadow-(--card-shadow)", className)}>
        {empty}
      </div>
    );
  }

  return (
    <ul role="list" aria-label={label} className={clsx("flex flex-col gap-2", className)}>
      {rows.map((row) => {
        const key = rowKey(row);
        const selected = selectedKey === key;
        const focused = focusedKey === key && !selected;
        const tone = rowTone?.(row);
        const body = (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 text-sm font-medium text-fg">{primary?.cell(row)}</div>
              {meta.length ? <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">{meta.map((c) => <span key={c.key}>{c.cell(row)}</span>)}</div> : null}
            </div>
            {secondary.length ? (
              <div className="flex flex-col gap-0.5 text-xs text-fg-secondary">
                {secondary.map((c) => (
                  <div key={c.key} className="flex min-w-0 items-baseline gap-2">
                    <span className="shrink-0 text-fg-tertiary">{c.header}</span>
                    <span className="min-w-0 truncate">{c.cell(row)}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </>
        );
        const cls = clsx(
          "flex w-full flex-col gap-1.5 rounded-(--card-radius) border border-(--card-border) bg-(--card-bg) px-4 py-3 text-left shadow-(--card-shadow) transition-[border-color,background-color,box-shadow] duration-fast",
          onSelect && "active:scale-[0.99] outline-none focus-visible:border-accent focus-visible:shadow-(--focus-ring)",
          focused && "border-focus/60 bg-hover/75 shadow-[inset_2px_0_0_var(--color-focus)]",
          selected && "border-accent/40 bg-selected shadow-[inset_2px_0_0_var(--color-accent)]",
          tone === "danger" && "border-state-danger/25 bg-state-danger-soft/30",
          tone === "muted" && "opacity-70",
        );
        return (
          <li key={key} data-queue-row={key}>
            {onSelect ? (
              <button type="button" aria-selected={selected} onClick={() => onSelect(row)} className={cls}>
                {body}
              </button>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
