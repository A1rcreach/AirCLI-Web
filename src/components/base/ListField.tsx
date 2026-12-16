import { useId, useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { X } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { FieldFrame } from "./field-frame";
import { describedBy } from "./field-control";

export interface ListFieldProps {
  label: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  placeholder?: string;
  /** 用等宽字体：地址、命令参数、别名 */
  mono?: boolean;
  disabled?: boolean;
  value: readonly string[];
  onChange: (next: readonly string[]) => void;
}

/**
 * 多值输入：已有的值是一排标签（各自可删），后面的输入框回车或逗号加一项，退格在空输入框里删最后一项；
 * 粘贴多行或逗号分隔的文本一次加多项。失焦时没确认的文字也加进去（不丢输入）。重复的值不再加。
 */
export function ListField({ label, description, error, optional, placeholder, mono, disabled, value, onChange }: ListFieldProps) {
  const { t } = useI18n();
  const id = useId();
  const [draft, setDraft] = useState("");
  const add = (text: string) => {
    const items = text.split(/[\n,]/).map((x) => x.trim()).filter((x) => x && !value.includes(x));
    if (items.length) onChange([...value, ...new Set(items)]);
    setDraft("");
  };
  return (
    <FieldFrame id={id} label={label} description={description} error={error} optional={optional}>
      <div
        className={clsx(
          "flex min-h-8 w-full flex-wrap items-center gap-1 rounded-sm border border-line bg-(--input-bg) px-1.5 py-1 text-sm text-fg shadow-[inset_0_1px_2px_rgb(0_0_0/0.12)] transition-[border-color,box-shadow] duration-fast hover:border-line-strong focus-within:border-(--color-focus) focus-within:shadow-[0_0_0_3px_var(--color-accent-tint)] data-[invalid=true]:border-state-danger",
          disabled && "opacity-60",
        )}
        data-invalid={Boolean(error)}
      >
        {value.map((item) => (
          <span key={item} className={clsx("inline-flex h-6 max-w-full items-center gap-1 rounded-xs border border-line-subtle bg-raised pl-2 pr-0.5 text-xs text-fg", mono && "font-mono")}>
            <span className="truncate">{item}</span>
            <button
              type="button"
              disabled={disabled}
              aria-label={t("field.list.remove", { item })}
              className="grid size-5 place-items-center rounded-xs text-fg-tertiary hover:bg-hover hover:text-fg"
              onClick={() => onChange(value.filter((x) => x !== item))}
            >
              <X aria-hidden className="size-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          disabled={disabled}
          value={draft}
          placeholder={value.length ? undefined : placeholder}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy(id, error, description)}
          className={clsx("h-6 min-w-24 flex-1 bg-transparent px-1 outline-none placeholder:text-fg-tertiary disabled:cursor-not-allowed", mono && "font-mono text-[calc(12.5px*var(--font-scale))]")}
          onChange={(e) => (/[\n,]/.test(e.target.value) ? add(e.target.value) : setDraft(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add(draft);
            } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text");
            if (/[\n,]/.test(text)) {
              e.preventDefault();
              add(draft + text);
            }
          }}
          onBlur={() => draft.trim() && add(draft)}
        />
      </div>
    </FieldFrame>
  );
}
