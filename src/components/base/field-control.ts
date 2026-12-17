import type { ReactNode } from "react";

/** 字段说明 / 错误的 aria-describedby 关联规则，与 FieldFrame 的 id 约定一致 */
export function describedBy(id: string, error?: ReactNode, description?: ReactNode): string | undefined {
  if (error) return `${id}-error`;
  if (description) return `${id}-desc`;
  return undefined;
}

export const controlFrameClassName =
  "flex h-10 w-full items-center gap-2 rounded-md border border-(--input-border) bg-(--input-bg) px-3 text-lg narrow:h-8 narrow:px-2.5 narrow:text-sm text-fg shadow-[inset_0_1px_2px_rgb(0_0_0/0.12)] " +
  "transition-[border-color,box-shadow,background-color] duration-fast ease-out hover:border-line-strong " +
  "focus-within:border-(--color-focus) focus-within:shadow-[0_0_0_3px_var(--color-accent-tint)] " +
  "data-[invalid=true]:border-state-danger data-[invalid=true]:focus-within:shadow-[0_0_0_3px_var(--color-danger-tint)]";
