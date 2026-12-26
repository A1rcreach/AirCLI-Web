import type { SettingDesc, SettingKey } from "./catalog";
export interface SequenceTarget<TTitleKey extends string = string> {
  id: string;
  titleKey: TTitleKey;
}

export type SettingControl = "switch" | "select" | "segmented" | "slider" | "checklist" | "ordered-checklist" | "rules" | "patterns" | "key-sequences";
export type SettingFormat = "milliseconds-as-seconds" | "percent" | "pixels" | "seconds" | "minutes";

/** 前端模块登记的展示提示：纯数据，不含组件、不含文案；key 写错编译不过。 */
export interface SettingHint {
  key: SettingKey;
  control?: SettingControl;
  format?: SettingFormat;
  /** key-sequences 控件的可选目标 */
  sequences?: { targets: readonly SequenceTarget[] };
}

export type HintIndex = ReadonlyMap<SettingKey, SettingHint>;

/** 收集各模块的提示；同一个键登记两次是错误（同一件事只有一个登记点）。 */
export function indexHints(lists: readonly (readonly SettingHint[])[]): HintIndex {
  const index = new Map<SettingKey, SettingHint>();
  for (const hint of lists.flat()) {
    if (index.has(hint.key)) throw new Error(`配置提示重复登记：${hint.key}`);
    index.set(hint.key, hint);
  }
  return index;
}

/** 登记了目录里没有的键：开发构建报错，正式构建忽略并警告。 */
export function checkHintsAgainstCatalog(index: HintIndex, items: readonly SettingDesc[], dev: boolean): void {
  const known = new Set(items.map((d) => d.key));
  const unknown = [...index.keys()].filter((k) => !known.has(k));
  if (unknown.length === 0) return;
  const message = `配置提示登记了目录里没有的键：${unknown.join(", ")}`;
  if (dev) throw new Error(message);
  console.warn(message);
}

/** 没有提示时按类型选控件：bool → 开关；enum ≤ 4 → 分段，否则下拉；int → 滑块；list → 多选清单。 */
export function controlFor(desc: SettingDesc, hint: SettingHint | undefined): SettingControl {
  if (hint?.control) return hint.control;
  switch (desc.kind) {
    case "bool":
      return "switch";
    case "enum":
      return (desc.values?.length ?? 0) <= 4 ? "segmented" : "select";
    case "int":
      return "slider";
    case "list":
      return "checklist";
  }
}
