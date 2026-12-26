import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";

/** 从固定取值里挑出若干项并排序（各表格的列配置）：已选的按顺序排在上面，可上移、下移、移除（至少留一项）；未选的列在下面，点一下加到末尾。 */
export function OrderedListControl({ value, options, label, disabled, labelId, onChange }: { value: readonly string[]; options: readonly string[]; label: (v: string) => string; disabled: boolean; labelId: string; onChange: (next: readonly string[]) => void }) {
  const { t } = useI18n();
  const selected = value.filter((v) => options.includes(v));
  const rest = options.filter((v) => !selected.includes(v));
  const move = (i: number, by: -1 | 1) => {
    const next = [...selected];
    const [item] = next.splice(i, 1);
    next.splice(i + by, 0, item as string);
    onChange(next);
  };
  const btn = "rounded-sm p-1 text-fg-tertiary hover:bg-hover hover:text-fg disabled:pointer-events-none disabled:opacity-40";
  return (
    <div role="group" aria-labelledby={labelId} className="flex w-72 flex-col gap-2">
      <ol className="flex flex-col gap-1">
        {selected.map((v, i) => (
          <li key={v} className="flex items-center gap-1 rounded-md border border-line-subtle bg-surface px-2 py-1">
            <span className="flex-1 truncate text-sm text-fg">{label(v)}</span>
            <button type="button" aria-label={t("settings.ordered.up", { name: label(v) })} disabled={disabled || i === 0} onClick={() => move(i, -1)} className={btn}>
              <ArrowUp aria-hidden className="size-3.5" />
            </button>
            <button type="button" aria-label={t("settings.ordered.down", { name: label(v) })} disabled={disabled || i === selected.length - 1} onClick={() => move(i, 1)} className={btn}>
              <ArrowDown aria-hidden className="size-3.5" />
            </button>
            <button type="button" aria-label={t("settings.ordered.remove", { name: label(v) })} disabled={disabled || selected.length <= 1} onClick={() => onChange(selected.filter((x) => x !== v))} className={btn}>
              <X aria-hidden className="size-3.5" />
            </button>
          </li>
        ))}
      </ol>
      {rest.length > 0 ? (
        <div className="flex flex-wrap justify-end gap-1.5">
          {rest.map((v) => (
            <button key={v} type="button" aria-label={t("settings.ordered.add", { name: label(v) })} disabled={disabled} onClick={() => onChange([...selected, v])} className="flex h-7 items-center gap-1 rounded-full border border-line-subtle px-2.5 text-xs text-fg-tertiary hover:text-fg disabled:opacity-50">
              <Plus aria-hidden className="size-3" />
              {label(v)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
