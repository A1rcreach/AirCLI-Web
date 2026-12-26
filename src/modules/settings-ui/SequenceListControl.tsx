import { useState } from "react";
import { Plus, X } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { tKey } from "../../i18n/locale";
import { findProblems, formatBinding, parseBinding, useShortcutBindings } from "../../primitive/keyboard";

import type { SequenceTarget } from "../../settings/hints";
export type { SequenceTarget };

/** 按键序列 → 目标 的列表编辑器（ui.shortcuts_go_to）：逐条检查语法与冲突，全部无误才保存。 */
export function SequenceListControl({ value, targets, disabled, labelId, onChange }: { value: readonly string[]; targets: readonly SequenceTarget[]; disabled: boolean; labelId: string; onChange: (next: readonly string[]) => void }) {
  const { t, tOr } = useI18n();
  const [draft, setDraft] = useState<string[]>(() => [...value]);
  // 冲突检查针对分发器里登记的全部绑定，扣掉这些条目自己登记的那几条
  const own = new Set(value.map((e) => "goto." + e));
  const taken = useShortcutBindings().filter((b) => !own.has(b.id)).map((b) => b.keys);
  const problems = findProblems(draft, { targets: new Set(targets.map((x) => x.id)), taken });
  const update = (next: string[]) => {
    setDraft(next);
    const p = findProblems(next, { targets: new Set(targets.map((x) => x.id)), taken });
    if (p.every((x) => x === null)) onChange(next.map((e) => formatBinding(parseBinding(e) ?? { keys: [], target: "" })));
  };
  /** 编辑中保留原样文本（含正在输入的空格），保存时才规范化 */
  const row = (entry: string) => {
    const eq = entry.indexOf("=");
    return eq < 0 ? { keysText: entry, target: "" } : { keysText: entry.slice(0, eq), target: entry.slice(eq + 1) };
  };
  return (
    <div role="group" aria-labelledby={labelId} className="flex w-[22rem] flex-col gap-1.5">
      {draft.length === 0 ? <p className="text-right text-xs text-fg-tertiary">{t("settings.sequences.empty")}</p> : null}
      {draft.map((entry, i) => {
        const b = row(entry);
        const problem = problems[i];
        return (
          <div key={i} className="flex flex-col gap-0.5">
            <div className="flex items-center gap-1.5">
              <input
                aria-label={t("settings.sequences.keys")}
                aria-invalid={problem ? true : undefined}
                disabled={disabled}
                value={b.keysText}
                placeholder="g s"
                onChange={(e) => update(draft.map((x, j) => (j === i ? e.target.value + "=" + b.target : x)))}
                className="h-8 w-24 rounded-md border border-line bg-inset px-2 font-mono text-sm text-fg outline-none focus-visible:border-accent aria-invalid:border-state-danger"
              />
              <span aria-hidden className="text-fg-tertiary">→</span>
              <select
                aria-label={t("settings.sequences.target")}
                disabled={disabled}
                value={b.target}
                onChange={(e) => update(draft.map((x, j) => (j === i ? b.keysText + "=" + e.target.value : x)))}
                className="h-8 flex-1 rounded-md border border-line bg-surface px-2 text-sm text-fg"
              >
                <option value="">—</option>
                {targets.map((x) => (
                  <option key={x.id} value={x.id}>{tOr(x.titleKey, x.titleKey)}</option>
                ))}
              </select>
              <button type="button" aria-label={t("settings.sequences.remove")} disabled={disabled} onClick={() => update(draft.filter((_, j) => j !== i))} className="rounded-sm p-1.5 text-fg-tertiary hover:bg-hover hover:text-fg">
                <X aria-hidden className="size-3.5" />
              </button>
            </div>
            {problem ? <p role="alert" className="text-xs text-state-danger">{tKey(t, "settings.sequences.problem.", problem)}</p> : null}
          </div>
        );
      })}
      <button type="button" disabled={disabled} onClick={() => setDraft([...draft, "="])} className="ml-auto flex h-7 items-center gap-1 rounded-md px-2 text-xs text-accent-fg hover:bg-hover">
        <Plus aria-hidden className="size-3.5" />
        {t("settings.sequences.add")}
      </button>
    </div>
  );
}
