import { Select as S } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import { useId, type ReactNode } from "react";
import { clsx } from "clsx";
import { useI18n } from "../../i18n/i18n-context";
import { FieldFrame } from "./field-frame";
import { controlFrameClassName, describedBy } from "./field-control";

export interface SelectOption<V extends string = string> {
  value: V;
  label: ReactNode;
  disabled?: boolean;
}

interface SelectProps<V extends string = string> {
  /** field：带可见标签的表单字段；filter：工具条里的胶囊，标签写在触发器里（“角色 · 全部”），无障碍名仍是标签 */
  variant?: "field" | "filter";
  label: ReactNode;
  options: readonly SelectOption<V>[];
  value?: V;
  defaultValue?: V;
  onValueChange?: (value: V) => void;
  placeholder?: string;
  description?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
}

export function Select<const V extends string = string>({ variant = "field", label, options, value, defaultValue, onValueChange, placeholder, description, error, disabled }: SelectProps<V>) {
  const id = useId();
  const { t } = useI18n();
  const handleValueChange = onValueChange
    ? (next: string) => {
        const matched = options.find((o) => o.value === next);
        if (matched) onValueChange(matched.value);
      }
    : undefined;
  const root = (trigger: ReactNode) => (
    <S.Root value={value} defaultValue={defaultValue} onValueChange={handleValueChange} disabled={disabled}>
      {trigger}
      <S.Portal>
        <S.Content
          data-surface="overlay"
          position="popper"
          sideOffset={6}
          className="z-(--z-popover) max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) origin-(--radix-select-content-transform-origin) overflow-hidden rounded-lg border border-(--overlay-border) bg-(--overlay-bg) p-1 shadow-(--overlay-shadow) backdrop-blur-(--surface-blur) animate-pop-in"
        >
          <S.Viewport>
            {options.map((option) => (
              <S.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className="relative flex h-9 cursor-default select-none items-center rounded-md pl-7 pr-2 text-sm text-fg outline-none transition-colors duration-instant data-[disabled]:text-fg-disabled data-[highlighted]:bg-hover narrow:h-8"
              >
                <S.ItemIndicator className="absolute left-2 inline-flex">
                  <Check aria-hidden className="size-3.5 text-accent-fg" />
                </S.ItemIndicator>
                <S.ItemText>{option.label}</S.ItemText>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
  if (variant === "filter")
    return root(
      <S.Trigger
        id={id}
        aria-label={typeof label === "string" ? label : undefined}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-(--input-border) bg-(--input-bg) px-3 text-sm text-fg shadow-highlight outline-none transition-[border-color,box-shadow] duration-fast hover:border-line-strong focus-visible:border-(--color-focus) focus-visible:shadow-[0_0_0_3px_var(--color-accent-tint)] disabled:opacity-60 narrow:h-8 narrow:px-2.5"
      >
        <span className="text-fg-tertiary">{label}</span>
        <span aria-hidden className="text-fg-disabled">·</span>
        <S.Value placeholder={placeholder ?? t("select.placeholder")} />
        <S.Icon>
          <ChevronDown aria-hidden className="size-3.5 text-fg-tertiary" />
        </S.Icon>
      </S.Trigger>,
    );
  return (
    <FieldFrame id={id} label={label} description={description} error={error}>
      {root(
        <S.Trigger
          id={id}
          aria-describedby={describedBy(id, error, description)}
          aria-invalid={Boolean(error) || undefined}
          data-invalid={Boolean(error)}
          className={clsx(controlFrameClassName, "justify-between text-left outline-none focus-visible:border-(--color-focus) data-[placeholder]:text-fg-tertiary disabled:opacity-60")}
        >
          <S.Value placeholder={placeholder ?? t("select.placeholder")} />
          <S.Icon>
            <ChevronDown aria-hidden className="size-4 text-fg-tertiary" />
          </S.Icon>
        </S.Trigger>,
      )}
    </FieldFrame>
  );
}
