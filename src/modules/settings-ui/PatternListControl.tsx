import { useState } from "react";
import { X } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";

/**
 * 自由文本的列表项（例如 discovery.docker.exclude_names 的通配模式）：每项一个可删的标签，输入框回车加一项。
 * 每项必须整串匹配目录给的 pattern，个数不超过 maxItems；不合格的不加进去并就地说明（最终以服务端为准）。
 */
export function PatternListControl({ value, pattern, maxItems, disabled, labelId, onChange }: { value: readonly string[]; pattern?: string; maxItems?: number; disabled: boolean; labelId: string; onChange: (next: readonly string[]) => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const whole = pattern ? new RegExp("^(?:" + pattern + ")$") : null;
  const add = () => {
    const item = draft.trim();
    if (!item) return;
    if (value.includes(item)) return setDraft("");
    if (whole && !whole.test(item)) return setProblem(t("settings.patterns.invalid", { item }));
    if (maxItems !== undefined && value.length >= maxItems) return setProblem(t("settings.patterns.full", { n: maxItems }));
    setProblem(null);
    setDraft("");
    onChange([...value, item]);
  };
  return (
    <div className="flex max-w-sm flex-col items-end gap-1.5">
      <ul aria-labelledby={labelId} className="flex flex-wrap justify-end gap-1.5 empty:hidden">
        {value.map((v) => (
          <li key={v} className="inline-flex h-7 items-center gap-1 rounded-full border border-line-subtle bg-inset pl-2.5 pr-1 font-mono text-2xs text-fg-secondary">
            {v}
            <button type="button" aria-label={t("settings.patterns.remove", { item: v })} disabled={disabled} onClick={() => onChange(value.filter((x) => x !== v))} className="grid size-5 place-items-center rounded-full text-fg-tertiary hover:bg-hover hover:text-fg disabled:opacity-50">
              <X aria-hidden className="size-3" />
            </button>
          </li>
        ))}
      </ul>
      {value.length === 0 ? <p className="text-xs text-fg-tertiary">{t("settings.patterns.empty")}</p> : null}
      <input
        aria-labelledby={labelId}
        aria-invalid={problem ? true : undefined}
        disabled={disabled}
        value={draft}
        spellCheck={false}
        autoComplete="off"
        placeholder={t("settings.patterns.placeholder")}
        onChange={(e) => {
          setDraft(e.target.value);
          setProblem(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          }
        }}
        onBlur={add}
        className="h-8 w-56 rounded-md border border-line bg-surface px-2 font-mono text-xs text-fg outline-none focus:border-accent disabled:opacity-50"
      />
      {problem ? <p role="alert" className="text-xs text-state-danger">{problem}</p> : null}
    </div>
  );
}
