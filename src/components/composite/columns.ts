import type { Column } from "./DataTable";

/**
 * 按配置项（audit.columns 这类列表）挑出要显示的列并排序：列的 key 就是配置里的取值。
 * 后端的取值表比各页能显示的多（拿不到数据的列），这样的取值直接略过；一列都没选出来时显示全部列。
 */
export function pickColumns<R>(selected: readonly string[], all: readonly Column<R>[]): Column<R>[] {
  const picked = selected.flatMap((id) => all.filter((c) => c.key === id));
  return picked.length > 0 ? picked : [...all];
}
