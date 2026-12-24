import type { Catalog, SettingDesc, SettingLocale, SettingScope, SettingValue } from "./catalog";
import type { SettingFormat } from "./hints";

/** 按作用范围收窄后的配置描述：在类型层面彻底隔离 account 与 system。 */
export type SettingDescFor<S extends SettingScope> = SettingDesc & {
  readonly scope: S;
};

/** 单个作用域下的有序类别分组。 */
export interface SettingCategoryGroup<S extends SettingScope> {
  readonly id: string;
  readonly label: string;
  readonly items: readonly SettingDescFor<S>[];
}

/** 面向特定作用域的配置目录只读投影。 */
export interface ScopedCatalogView<S extends SettingScope> {
  readonly scope: S;
  readonly categories: readonly SettingCategoryGroup<S>[];
  readonly firstCategoryId: string | undefined;
  readonly categoryById: (id: string) => SettingCategoryGroup<S> | undefined;
}

/** 类型守卫：将通用 SettingDesc 精确收窄至目标作用域 S。 */
export function isSettingInScope<S extends SettingScope>(
  desc: SettingDesc,
  scope: S,
): desc is SettingDescFor<S> {
  return desc.scope === scope;
}

/**
 * 将原始配置目录按作用域投影为不可变视图：
 * - 同类项按 order 升序稳定排序；
 * - 类别保持目录中首次出现的顺序；
 * - O(1) categoryById 查询索引。
 */
export function projectCatalogByScope<S extends SettingScope>(
  catalog: Catalog,
  scope: S,
  locale: SettingLocale,
): ScopedCatalogView<S> {
  const buckets = new Map<string, SettingDescFor<S>[]>();
  const scopedItems = catalog.items
    .filter((item): item is SettingDescFor<S> => isSettingInScope(item, scope))
    .sort((a, b) => a.order - b.order);

  for (const item of scopedItems) {
    const existing = buckets.get(item.category);
    if (existing) existing.push(item);
    else buckets.set(item.category, [item]);
  }

  const categories: SettingCategoryGroup<S>[] = [];
  const index = new Map<string, SettingCategoryGroup<S>>();
  for (const [id, items] of buckets) {
    const group: SettingCategoryGroup<S> = {
      id,
      label: catalog.categories[id]?.[locale] ?? id,
      items,
    };
    categories.push(group);
    index.set(id, group);
  }

  return {
    scope,
    categories,
    firstCategoryId: categories[0]?.id,
    categoryById: (id: string) => index.get(id),
  };
}

/** 提取某类别下对普通账号公开（只读）的系统级约束项。 */
export function projectPublicSystemConstraints(
  catalog: Catalog,
  category: string,
): readonly SettingDescFor<"system">[] {
  return catalog.items
    .filter(
      (item): item is SettingDescFor<"system"> =>
        isSettingInScope(item, "system") && item.public && item.category === category,
    )
    .sort((a, b) => a.order - b.order);
}

/** 格式化配置值（纯函数，无 React / i18n Hook 耦合）。 */
export function formatSettingValue(
  value: SettingValue,
  desc: SettingDesc,
  format: SettingFormat | undefined,
  locale: SettingLocale,
  booleanLabels: { readonly on: string; readonly off: string },
): string {
  if (typeof value === "boolean") return value ? booleanLabels.on : booleanLabels.off;
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "number") {
    if (format === "milliseconds-as-seconds" || desc.key.endsWith("_ms")) return `${(value / 1000).toFixed(1)} s`;
    if (format === "percent" || desc.key === "ui.font_scale") return `${value}%`;
    if (format === "pixels") return `${value} px`;
    if (format === "seconds") return `${value} s`;
    if (format === "minutes") return `${value} min`;
    return String(value);
  }
  return desc.text[locale].values?.[String(value)] ?? String(value);
}
